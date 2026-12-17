const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { setAuthCookies, clearAuthCookies, verifyRefreshToken, hashToken } = require('../utils/jwt');
const {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  sendEmail,
  isEmailConfigured,
  getTransporter,
} = require('../services/emailService');
const { logger } = require('../config/logger');
const crypto = require('crypto');

const resendAttempts = new Map();

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

async function issueAuth(res, req, user, message, status = 200) {
  const { accessToken } = await setAuthCookies(res, user, req);
  return res
    .status(status)
    .json(ApiResponse.success({ accessToken, user }, message, status));
}

const register = asyncHandler(async (req, res) => {
  const { firstName, lastName, email, password, phone, country } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const user = await User.create({
    firstName,
    lastName,
    email,
    password,
    phone,
    country,
    role: 'guest',
    isEmailVerified: false,
    consent: {
      marketing: Boolean(req.body.marketingConsent),
      dataProcessing: true,
      consentGivenAt: new Date(),
      consentVersion: '1.0',
    },
  });

  let emailSent = false;
  try {
    await sendVerificationEmail(user);
    emailSent = true;
  } catch (err) {
    logger.error(`Verification email failed for ${user.email}: ${err.message}`);
  }

  return res.status(201).json(
    ApiResponse.success(
      { user, emailSent },
      emailSent
        ? 'Registered successfully. A verification code was sent to your email.'
        : 'Registered successfully. Please request a new verification code to continue.',
      201
    )
  );
});

const verifyEmail = asyncHandler(async (req, res) => {
  const { email, code } = req.body;
  const user = await User.findOne({ email }).select('+emailVerifyCode +emailVerifyExpires');

  if (!user) throw new ApiError(404, 'User not found');
  if (user.isEmailVerified) throw new ApiError(400, 'Email is already verified');
  if (!user.emailVerifyCode || !user.emailVerifyExpires || user.emailVerifyExpires < new Date()) {
    throw new ApiError(400, 'Verification code has expired. Please request a new code.');
  }
  if (sha256(String(code).trim()) !== user.emailVerifyCode) {
    throw new ApiError(400, 'Invalid verification code');
  }

  user.isEmailVerified = true;
  user.emailVerifyCode = undefined;
  user.emailVerifyExpires = undefined;
  await user.save();

  try {
    await sendWelcomeEmail(user);
  } catch (err) {
    logger.error(`Welcome email failed for ${user.email}: ${err.message}`);
  }

  return issueAuth(res, req, user, 'Email verified successfully');
});

const resendVerify = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (!user) throw new ApiError(404, 'User not found');
  if (user.isEmailVerified) throw new ApiError(400, 'Email is already verified');

  const last = resendAttempts.get(email) || 0;
  if (Date.now() - last < 60 * 1000) {
    throw new ApiError(429, 'Please wait at least a minute before requesting another code');
  }
  resendAttempts.set(email, Date.now());

  await sendVerificationEmail(user);

  return res
    .status(200)
    .json(ApiResponse.success(null, 'A new verification code was sent to your email'));
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (user.status === 'suspended') {
    throw new ApiError(403, 'This account has been suspended. Please contact the administrator.');
  }
  if (user.status === 'inactive') {
    throw new ApiError(403, 'This account is inactive. Please contact the administrator.');
  }

  if (user.role === 'guest' && !user.isEmailVerified) {
    throw new ApiError(403, 'Please verify your email before logging in');
  }

  user.lastLoginAt = new Date();
  await user.save();

  return issueAuth(res, req, user, 'Logged in successfully');
});

const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (!token) throw new ApiError(401, 'Refresh token missing');

  let decoded;
  try {
    decoded = verifyRefreshToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') throw new ApiError(401, 'Refresh token expired');
    throw new ApiError(401, 'Invalid refresh token');
  }

  const record = await RefreshToken.findOne({ tokenHash: hashToken(token) });
  if (!record || record.expiresAt < new Date()) {
    if (record) await record.deleteOne();
    throw new ApiError(401, 'Refresh token has been revoked');
  }

  const user = await User.findById(decoded.id);
  if (!user || user.status !== 'active') {
    await record.deleteOne();
    throw new ApiError(401, 'User no longer exists or is inactive');
  }
  if ((user.tokenVersion || 0) !== (decoded.tokenVersion || 0)) {
    await record.deleteOne();
    throw new ApiError(401, 'Refresh token has been revoked');
  }

  await record.deleteOne();
  return issueAuth(res, req, user, 'Token refreshed');
});

const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) {
    await RefreshToken.deleteOne({ tokenHash: hashToken(token) });
  } else if (req.user?.id) {
    await RefreshToken.deleteMany({ user: req.user.id });
  }
  clearAuthCookies(res);
  return res.status(200).json(ApiResponse.success(null, 'Logged out successfully'));
});

const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, 'User not found');
  return res.status(200).json(ApiResponse.success({ user }, 'Profile retrieved'));
});

const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  if (user) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = sha256(rawToken);
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    try {
      await sendPasswordResetEmail(user, rawToken);
    } catch (err) {
      logger.error(`Password reset email failed for ${user.email}: ${err.message}`);
    }
  }

  return res.status(200).json(
    ApiResponse.success(null, 'If an account exists for this email, a password reset link has been sent')
  );
});

const resetPassword = asyncHandler(async (req, res) => {
  const { email, token, newPassword } = req.body;
  const user = await User.findOne({ email }).select('+resetPasswordToken +resetPasswordExpires');

  if (
    !user ||
    !user.resetPasswordToken ||
    sha256(String(token).trim()) !== user.resetPasswordToken ||
    !user.resetPasswordExpires ||
    user.resetPasswordExpires < new Date()
  ) {
    throw new ApiError(400, 'Reset token is invalid or has expired');
  }

  user.password = newPassword;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.isEmailVerified = true;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await RefreshToken.deleteMany({ user: user._id });
  clearAuthCookies(res);

  return res.status(200).json(ApiResponse.success(null, 'Password reset successfully. Please log in.'));
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.id).select('+password');
  if (!user) throw new ApiError(404, 'User not found');

  if (user.password) {
    if (!currentPassword || !(await user.comparePassword(currentPassword))) {
      throw new ApiError(401, 'Current password is incorrect');
    }
  }

  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  const currentHash = req.cookies?.refreshToken ? hashToken(req.cookies.refreshToken) : null;
  const filter = currentHash
    ? { user: user._id, tokenHash: { $ne: currentHash } }
    : { user: user._id };
  await RefreshToken.deleteMany(filter);

  return res.status(200).json(ApiResponse.success(null, 'Password changed successfully'));
});

const testEmail = asyncHandler(async (req, res) => {
  const configured = isEmailConfigured();
  const target = process.env.ADMIN_GMAIL || process.env.ADMIN_EMAIL || req.user?.email;
  if (!configured) {
    return res.status(400).json(
      ApiResponse.error(
        'Gmail is not configured. Set real ADMIN_GMAIL and ADMIN_GMAIL_APP_PASSWORD values in server/.env (with Gmail 2-Step Verification and an App Password).',
        400
      )
    );
  }
  try {
    const transporter = getTransporter();
    await transporter.verify();
    const info = await sendEmail({
      to: target,
      subject: 'LuxuryStay Email System Test',
      text: `This is a test email from LuxuryStay HMS sent at ${new Date().toISOString()}.`,
      html: `<p>This is a test email from <strong>LuxuryStay HMS</strong>.</p><p>Sent at: ${new Date().toISOString()}</p>`,
    });
    return res.status(200).json(
      ApiResponse.success({ to: target, messageId: info.messageId, configured }, 'Test email sent successfully')
    );
  } catch (err) {
    logger.error(`Test email failed: ${err.message}`);
    return res.status(500).json(
      ApiResponse.error(`Email send failed: ${err.message}`, 500)
    );
  }
});

module.exports = {
  register,
  verifyEmail,
  resendVerify,
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword,
  testEmail,
};
