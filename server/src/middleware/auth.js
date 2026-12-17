const { verifyAccessToken } = require('../utils/jwt');
const { ApiError, asyncHandler } = require('../utils/errors');
const User = require('../models/User');

function extractToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme === 'Bearer' && token) return token;
  return req.cookies?.accessToken || null;
}

const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw new ApiError(401, 'Authentication required');
  }
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') throw new ApiError(401, 'Token expired');
    throw new ApiError(401, 'Invalid token');
  }
  // Re-check the account in the DB so deleted/disabled users and role
  // changes take effect immediately instead of at token expiry.
  const user = await User.findById(payload.id).select('role staffRole isEmailVerified status');
  if (!user) {
    throw new ApiError(401, 'Account no longer exists');
  }
  if (user.status !== 'active') {
    throw new ApiError(403, 'Account is not active');
  }
  req.user = {
    ...payload,
    role: user.role,
    staffRole: user.staffRole || undefined,
    isEmailVerified: Boolean(user.isEmailVerified),
  };
  req.userId = req.user.id;
  next();
});

const optionalAuthenticate = (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  try {
    req.user = verifyAccessToken(token);
    req.userId = req.user.id;
  } catch (err) {
    req.user = undefined;
  }
  return next();
};

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required'));
    }
    const matches =
      allowedRoles.includes(req.user.role) ||
      (req.user.staffRole && allowedRoles.includes(req.user.staffRole));
    if (!matches) {
      return next(new ApiError(403, 'You do not have permission to perform this action'));
    }
    return next();
  };
}

function authorizeStaff(...staffRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required'));
    }
    if (req.user.role === 'admin') return next();
    if (req.user.role === 'staff' && staffRoles.includes(req.user.staffRole)) return next();
    return next(new ApiError(403, 'Your staff role does not permit this action'));
  };
}

const verifyEmail = asyncHandler(async (req, res, next) => {
  if (!req.user) throw new ApiError(401, 'Authentication required');
  const user = await User.findById(req.user.id).select('isEmailVerified status');
  if (!user) throw new ApiError(401, 'Account no longer exists');
  if (!user.isEmailVerified) {
    throw new ApiError(403, 'Please verify your email before continuing');
  }
  next();
});

module.exports = {
  authenticate,
  protect: authenticate,
  auth: authenticate,
  optionalAuthenticate,
  authorize,
  authorizeStaff,
  verifyEmail,
};
