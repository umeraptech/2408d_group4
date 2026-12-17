const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const Reservation = require('../models/Reservation');
const Invoice = require('../models/Invoice');
const Feedback = require('../models/Feedback');
const ServiceRequest = require('../models/ServiceRequest');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { sendStaffAccountCreated, sendMembershipUpgradeEmail } = require('../services/emailService');
const { uploadToCloudinary, deleteFromCloudinary } = require('../services/uploadService');
const { generateUserDataExportPdf } = require('../services/pdfService');
const { logger } = require('../config/logger');

const SELF_FIELDS = ['firstName', 'lastName', 'phone', 'country', 'avatar', 'preferences'];
const ADMIN_EXTRA_FIELDS = ['role', 'staffRole', 'status', 'isFeatured', 'membershipTier', 'rewardPoints'];

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAdminAccount(user) {
  return user.role === 'admin';
}

const listUsers = asyncHandler(async (req, res) => {
  const { role, staffRole, status, search } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

  const filter = {};
  if (role) filter.role = role;
  if (staffRole) filter.staffRole = staffRole;
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegExp(search), 'i');
    filter.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort('-createdAt').skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Users retrieved'
    )
  );
});

const getUser = asyncHandler(async (req, res) => {
  const isSelf = String(req.params.id) === String(req.user.id);
  if (req.user.role !== 'admin' && !isSelf) {
    throw new ApiError(403, 'You do not have permission to view this user');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  return res.status(200).json(ApiResponse.success({ user }, 'User retrieved'));
});

const createStaff = asyncHandler(async (req, res) => {
  const { firstName, lastName, email, phone, staffRole, password } = req.body;

  const existing = await User.findOne({ email });
  if (existing) throw new ApiError(409, 'An account with this email already exists');

  const user = await User.create({
    firstName,
    lastName,
    email,
    phone,
    staffRole,
    password,
    role: 'staff',
    isEmailVerified: true,
    status: 'active',
    createdBy: req.user.id,
  });

  try {
    await sendStaffAccountCreated(user, password);
  } catch (err) {
    logger.error(`Staff account email failed for ${user.email}: ${err.message}`);
  }

  return res.status(201).json(ApiResponse.success({ user }, 'Staff account created', 201));
});

const updateUser = asyncHandler(async (req, res) => {
  const isSelf = String(req.params.id) === String(req.user.id);
  const isAdmin = req.user.role === 'admin';
  if (!isAdmin && !isSelf) {
    throw new ApiError(403, 'You do not have permission to update this user');
  }

  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');

  const targetIsAdmin = isAdminAccount(user);
  const allowed = isAdmin && !targetIsAdmin
    ? [...SELF_FIELDS, ...ADMIN_EXTRA_FIELDS]
    : SELF_FIELDS;

  if (targetIsAdmin && isAdmin && ('role' in req.body || 'status' in req.body || 'staffRole' in req.body)) {
    throw new ApiError(400, 'The system administrator account cannot be modified this way');
  }

  allowed.forEach((field) => {
    if (field in req.body && req.body[field] !== undefined) {
      user[field] = req.body[field];
    }
  });

  if (user.role === 'staff' && !user.staffRole) {
    throw new ApiError(400, 'Staff accounts require a staffRole');
  }
  if (user.role !== 'staff') user.staffRole = null;

  await user.save();
  return res.status(200).json(ApiResponse.success({ user }, 'User updated'));
});

const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (isAdminAccount(user)) {
    throw new ApiError(400, 'The system administrator account cannot be deleted');
  }
  if (String(user._id) === String(req.user.id)) {
    throw new ApiError(400, 'You cannot delete your own account');
  }

  user.status = 'inactive';
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  await RefreshToken.deleteMany({ user: user._id });

  return res.status(200).json(ApiResponse.success({ user }, 'User deactivated'));
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (isAdminAccount(user)) {
    throw new ApiError(400, 'The system administrator account status cannot be changed');
  }

  user.status = req.body.status;
  if (req.body.status !== 'active') {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }
  await user.save();

  if (req.body.status !== 'active') {
    await RefreshToken.deleteMany({ user: user._id });
  }

  return res.status(200).json(ApiResponse.success({ user }, 'User status updated'));
});

const updateDuty = asyncHandler(async (req, res) => {
  const isSelf = String(req.params.id) === String(req.user.id);
  if (req.user.role !== 'admin' && !isSelf) {
    throw new ApiError(403, 'You do not have permission to update duty status');
  }

  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'guest') {
    throw new ApiError(400, 'Only staff accounts have duty status');
  }

  user.isOnDuty = typeof req.body.isOnDuty === 'boolean' ? req.body.isOnDuty : !user.isOnDuty;
  await user.save();

  return res.status(200).json(ApiResponse.success({ user }, 'Duty status updated'));
});

async function replaceAvatar(user, file) {
  if (user.avatar && user.avatar.publicId) {
    await deleteFromCloudinary(user.avatar.publicId).catch(() => {});
  }
  const uploaded = await uploadToCloudinary(file, 'avatars');
  user.avatar = { url: uploaded.url, publicId: uploaded.publicId };
  await user.save();
  return user;
}

const uploadMyAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No image file provided');
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, 'User not found');
  await replaceAvatar(user, req.file);
  return res.status(200).json(ApiResponse.success({ user }, 'Avatar updated'));
});

const uploadAvatar = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (!req.file) throw new ApiError(400, 'No image file provided');
  await replaceAvatar(user, req.file);
  return res.status(200).json(ApiResponse.success({ user }, 'Avatar updated'));
});

// GDPR data portability: everything held about the signed-in user as a PDF.
const exportMyData = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [user, reservations, invoices, feedback, serviceRequests] = await Promise.all([
    User.findById(userId).select('-password -emailVerifyCode -resetPasswordToken'),
    Reservation.find({ guest: userId }).populate('room roomType'),
    Invoice.find({ guest: userId }),
    Feedback.find({ guest: userId }).populate('reservation', 'bookingId'),
    ServiceRequest.find({ guest: userId }),
  ]);
  if (!user) throw new ApiError(404, 'User not found');

  const pdfBuffer = await generateUserDataExportPdf({
    user,
    reservations,
    invoices,
    feedback,
    serviceRequests,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="luxurystay-data-export.pdf"');
  return res.status(200).send(pdfBuffer);
});

// GDPR right to erasure: anonymize PII, deactivate, revoke sessions.
// Reservation/invoice records are kept (unlinked from identity) for financial compliance.
const deleteMyAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'admin') throw new ApiError(403, 'Admin accounts cannot be self-deleted');

  if (user.avatar && user.avatar.publicId) {
    await deleteFromCloudinary(user.avatar.publicId).catch(() => {});
  }
  user.firstName = 'Deleted';
  user.lastName = 'User';
  user.email = `deleted+${user._id}@anon.example`;
  user.phone = null;
  user.country = '';
  user.preferences = {
    preferredRoomType: '', bedPreference: '', dietary: '', floorPreference: '', specialRequests: '',
  };
  user.avatar = { url: '', publicId: '' };
  user.consent = { marketing: false, dataProcessing: false, consentGivenAt: null, consentVersion: '1.0' };
  user.status = 'inactive';
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.googleId = undefined;
  await user.save();
  await RefreshToken.deleteMany({ user: user._id });

  return res.status(200).json(ApiResponse.success({}, 'Your account has been deleted'));
});

const MEMBERSHIP_PRICES = {
  silver: 0,
  gold: 199,
  platinum: 499,
};

const TIER_ORDER = { silver: 0, gold: 1, platinum: 2 };

const upgradeMembership = asyncHandler(async (req, res) => {
  const { targetTier, paymentMethod, transactionId } = req.body;
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, 'User not found');

  const currentTierLevel = TIER_ORDER[user.membershipTier] ?? 0;
  const targetTierLevel = TIER_ORDER[targetTier] ?? -1;
  if (targetTierLevel <= currentTierLevel) {
    throw new ApiError(400, `You are already ${user.membershipTier} tier. You can only upgrade to a higher tier.`);
  }

  if (!['gold', 'platinum'].includes(targetTier)) {
    throw new ApiError(400, 'Invalid target tier');
  }
  const price = MEMBERSHIP_PRICES[targetTier];
  if (!price) throw new ApiError(400, 'Cannot upgrade to this tier');

  // FAKE PAYMENT (demo) — records the transaction without charging.
  // In production this would call Stripe/PayPal.
  const fakePaymentResult = {
    success: true,
    transactionId: transactionId || `fake_txn_${Date.now()}`,
    amount: price,
    currency: 'USD',
    method: paymentMethod || 'card',
    paidAt: new Date().toISOString(),
    cardLast4: '4242',
    cardBrand: 'Visa',
  };

  user.membershipTier = targetTier;
  user.rewardPoints = (user.rewardPoints || 0) + (targetTier === 'platinum' ? 5000 : 2000);
  await user.save();

  logger.info(`Membership upgrade: ${user.email} → ${targetTier} ($${price}) txn=${fakePaymentResult.transactionId}`);

  try {
    await sendMembershipUpgradeEmail(user, targetTier, fakePaymentResult);
  } catch (err) {
    logger.warn(`Upgrade email failed: ${err.message}`);
  }

  return res.status(200).json(
    ApiResponse.success(
      { user, payment: fakePaymentResult },
      `Congratulations! You are now a ${targetTier} member`
    )
  );
});

const listStaffDirectory = asyncHandler(async (req, res) => {
  const filter = { role: 'staff', status: 'active' };
  if (req.query.staffRole) filter.staffRole = req.query.staffRole;
  const users = await User.find(filter)
    .select('firstName lastName email staffRole isOnDuty status')
    .sort('firstName lastName');
  return res.status(200).json(ApiResponse.success({ users }, 'Staff directory retrieved'));
});

const listGuestDirectory = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter = { role: 'guest' };
  if (search) {
    const rx = new RegExp(escapeRegExp(search), 'i');
    filter.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }];
  }
  const [users, total] = await Promise.all([
    User.find(filter)
      .select('firstName lastName email phone country membershipTier rewardPoints status isEmailVerified createdAt')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);
  return res.status(200).json(
    ApiResponse.success(
      { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Guest directory retrieved'
    )
  );
});

const getFeaturedStaff = asyncHandler(async (req, res) => {
  let staff = await User.find({
    role: { $in: ['admin', 'staff'] },
    isFeatured: true,
    status: 'active',
  })
    .select('firstName lastName role staffRole avatar isFeatured')
    .limit(4);

  if (!staff.length) {
    staff = await User.find({
      role: { $in: ['admin', 'staff'] },
      staffRole: { $in: ['manager', null] },
      status: 'active',
    })
      .select('firstName lastName role staffRole avatar isFeatured')
      .limit(4);
  }

  return res.status(200).json(ApiResponse.success({ staff }, 'Featured staff'));
});

module.exports = {
  listUsers,
  listStaffDirectory,
  listGuestDirectory,
  getFeaturedStaff,
  getUser,
  createStaff,
  updateUser,
  deleteUser,
  updateUserStatus,
  updateDuty,
  uploadMyAvatar,
  uploadAvatar,
  exportMyData,
  deleteMyAccount,
  upgradeMembership,
};
