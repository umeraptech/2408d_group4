const passport = require('passport');
const { Strategy: GoogleStrategy } = require('passport-google-oauth20');
const User = require('../models/User');
const { ApiError } = require('../utils/errors');
const { sendWelcomeEmail } = require('../services/emailService');
const { logger } = require('./logger');

async function googleVerify(accessToken, refreshToken, profile, done) {
  try {
    const email = profile.emails?.[0]?.value?.toLowerCase();
    if (!email) return done(new ApiError(400, 'Google account has no email address'), null);

    if (!email.endsWith('@gmail.com')) {
      return done(new ApiError(400, 'Google login requires a Gmail address'), null);
    }

    let user = await User.findOne({ email });

    if (user && user.role === 'staff') {
      return done(new ApiError(403, 'Staff accounts must log in with email and password'), null);
    }

    const givenName = profile.name?.givenName || profile.displayName?.split(' ')[0] || 'Guest';
    const familyName = profile.name?.familyName || profile.displayName?.split(' ').slice(1).join(' ') || 'User';

    if (!user) {
      user = await User.create({
        firstName: givenName,
        lastName: familyName,
        email,
        googleId: profile.id,
        role: 'guest',
        isEmailVerified: true,
        avatar: { url: profile.photos?.[0]?.value || '' },
        consent: {
          marketing: false,
          dataProcessing: true,
          consentGivenAt: new Date(),
          consentVersion: '1.0',
        },
      });
      try {
        await sendWelcomeEmail(user);
      } catch (err) {
        logger.warn(`Welcome email failed for ${email}: ${err.message}`);
      }
    } else {
      if (!user.googleId) user.googleId = profile.id;
      user.isEmailVerified = true;
      if (!user.avatar?.url && profile.photos?.[0]?.value) {
        user.avatar = { ...(user.avatar?.toObject?.() || user.avatar || {}), url: profile.photos[0].value };
      }
      await user.save();
    }

    return done(null, user);
  } catch (err) {
    return done(err, null);
  }
}

const isPlaceholder = (v) => !v || v.includes('xxx') || v.includes('REPLACE') || v.includes('xxxxxxxx');
const clientID = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const callbackURL = process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/auth/google/callback';

const isGoogleConfigured = !isPlaceholder(clientID) && !isPlaceholder(clientSecret);

if (isGoogleConfigured) {
  passport.use(new GoogleStrategy({ clientID, clientSecret, callbackURL }, googleVerify));
} else {
  logger.warn('Google OAuth is not configured (placeholder credentials); guest Google login is disabled.');
}

passport.serializeUser((user, done) => done(null, user._id));

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    return done(null, user);
  } catch (err) {
    return done(err, null);
  }
});

module.exports = passport;
module.exports.isGoogleConfigured = isGoogleConfigured;
module.exports.googleVerify = googleVerify;
