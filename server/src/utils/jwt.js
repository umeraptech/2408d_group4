const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const RefreshToken = require('../models/RefreshToken');

const ACCESS_DEFAULT_MS = 15 * 60 * 1000;
const REFRESH_DEFAULT_MS = 7 * 24 * 60 * 60 * 1000;

function parseDurationMs(value, fallbackMs) {
  if (!value) return fallbackMs;
  const m = /^(\d+)([smhd])$/.exec(String(value).trim());
  if (!m) return fallbackMs;
  const mult = { s: 1000, m: 60 * 1000, h: 3600 * 1000, d: 24 * 3600 * 1000 };
  return Number(m[1]) * mult[m[2]];
}

function accessSecret() {
  if (process.env.JWT_ACCESS_SECRET) return process.env.JWT_ACCESS_SECRET;
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_ACCESS_SECRET is not configured');
  return 'dev-only-access-secret-change-me';
}

function refreshSecret() {
  if (process.env.JWT_REFRESH_SECRET) return process.env.JWT_REFRESH_SECRET;
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_REFRESH_SECRET is not configured');
  return 'dev-only-refresh-secret-change-me';
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signAccessToken(user) {
  const payload = {
    id: String(user._id),
    role: user.role,
    jti: crypto.randomUUID(),
    isEmailVerified: Boolean(user.isEmailVerified),
  };
  if (user.role === 'staff' && user.staffRole) payload.staffRole = user.staffRole;
  return jwt.sign(payload, accessSecret(), {
    expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m',
  });
}

function signRefreshToken(user) {
  return jwt.sign(
    { id: String(user._id), tokenVersion: user.tokenVersion || 0, jti: crypto.randomUUID() },
    refreshSecret(),
    { expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d' }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, accessSecret());
}

function verifyRefreshToken(token) {
  return jwt.verify(token, refreshSecret());
}

function cookieBase() {
  return {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
  };
}

async function createRefreshToken(user, req) {
  const token = signRefreshToken(user);
  const ttlMs = parseDurationMs(process.env.JWT_REFRESH_EXPIRES, REFRESH_DEFAULT_MS);
  const record = await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + ttlMs),
    userAgent: req?.headers?.['user-agent'],
    ip: req?.ip,
  });
  return { token, record };
}

async function setAuthCookies(res, user, req) {
  const accessToken = signAccessToken(user);
  const { token: refreshToken } = await createRefreshToken(user, req);

  res.cookie('accessToken', accessToken, {
    ...cookieBase(),
    path: '/',
    maxAge: parseDurationMs(process.env.JWT_ACCESS_EXPIRES, ACCESS_DEFAULT_MS),
  });
  res.cookie('refreshToken', refreshToken, {
    ...cookieBase(),
    path: '/api/auth/refresh',
    maxAge: parseDurationMs(process.env.JWT_REFRESH_EXPIRES, REFRESH_DEFAULT_MS),
  });

  return { accessToken };
}

function clearAuthCookies(res) {
  res.clearCookie('accessToken', { ...cookieBase(), path: '/' });
  res.clearCookie('refreshToken', { ...cookieBase(), path: '/api/auth/refresh' });
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  createRefreshToken,
  setAuthCookies,
  clearAuthCookies,
  hashToken,
  parseDurationMs,
};
