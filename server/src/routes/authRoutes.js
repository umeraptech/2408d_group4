const express = require('express');
const passport = require('../config/passport');
const { isGoogleConfigured } = require('../config/passport');
const { authenticate, authorize, optionalAuthenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authRateLimiter, passwordResetRateLimiter } = require('../middleware/rateLimit');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError } = require('../utils/errors');
const { setAuthCookies } = require('../utils/jwt');
const {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerifySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} = require('../validations/userValidation');
const authController = require('../controllers/authController');

const router = express.Router();
const maybeAuthLimit = process.env.NODE_ENV === 'test' ? [] : [authRateLimiter];

router.post('/register', ...maybeAuthLimit, validate(registerSchema), authController.register);
router.post('/verify-email', passwordResetRateLimiter, validate(verifyEmailSchema), authController.verifyEmail);
router.post('/resend-verify', passwordResetRateLimiter, validate(resendVerifySchema), authController.resendVerify);
router.post('/login', ...maybeAuthLimit, validate(loginSchema), authController.login);

router.get('/google', (req, res, next) => {
  if (!isGoogleConfigured) {
    return res
      .status(503)
      .json(ApiResponse.error('Google login is not configured on this server', 503));
  }
  return passport.authenticate('google', { scope: ['profile', 'email'], session: false })(req, res, next);
});

router.get(
  '/google/callback',
  (req, res, next) => {
    if (!isGoogleConfigured) {
      return res
        .status(503)
        .json(ApiResponse.error('Google login is not configured on this server', 503));
    }
    return next();
  },
  (req, res, next) => {
    passport.authenticate('google', { session: false }, async (err, user) => {
      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      if (err) {
        const status = err instanceof ApiError ? err.statusCode : 500;
        if (status === 400) {
          return res.status(400).json(ApiResponse.error(err.message, 400));
        }
        return res.redirect(`${clientUrl}/auth/callback?error=${encodeURIComponent(err.message || 'Google login failed')}`);
      }
      if (!user) {
        return res.redirect(`${clientUrl}/auth/callback?error=Google%20login%20failed`);
      }
      if (user.status !== 'active') {
        return res.redirect(`${clientUrl}/auth/callback?error=Account%20is%20not%20active`);
      }
      try {
        user.lastLoginAt = new Date();
        await user.save();
        const { accessToken } = await setAuthCookies(res, user, req);
        return res.redirect(`${clientUrl}/auth/callback?token=${accessToken}`);
      } catch (e) {
        return next(e);
      }
    })(req, res, next);
  }
);

router.post('/refresh', authController.refresh);
router.post('/logout', optionalAuthenticate, authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/forgot-password', passwordResetRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', passwordResetRateLimiter, validate(resetPasswordSchema), authController.resetPassword);
router.post('/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);
router.get('/test-email', authenticate, authorize('admin'), authController.testEmail);

module.exports = router;
