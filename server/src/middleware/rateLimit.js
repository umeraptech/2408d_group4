const rateLimitModule = require('express-rate-limit');
const rateLimit = rateLimitModule;
const ipKeyGenerator = rateLimitModule.ipKeyGenerator || ((req) => req.ip);

const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 900000;
const isTest = process.env.NODE_ENV === 'test';

function handler(message) {
  return (req, res) => {
    res.status(429).json({ success: false, status: 429, message });
  };
}

// Global limiter for the whole API. Health checks are exempt so monitors
// and load balancers are never throttled.
const globalRateLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX) || 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => isTest || (req.path || '').startsWith('/api/health'),
  handler: handler('Too many requests, please try again later.'),
});

// Strict limiter for credential endpoints (login/register). Keyed by IP+email
// when an email is present so one attacker cannot exhaust a shared NAT IP.
const authRateLimiter = rateLimit({
  windowMs,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  keyGenerator: (req) => {
    const email = (req.body && req.body.email ? String(req.body.email) : '').toLowerCase();
    return email ? `${ipKeyGenerator(req)}:${email}` : ipKeyGenerator(req);
  },
  handler: handler('Too many authentication attempts, please try again later.'),
});

// Limiter for email-code / password-reset flows (forgot, reset, resend, verify).
const passwordResetRateLimiter = rateLimit({
  windowMs,
  max: Number(process.env.PASSWORD_RESET_RATE_LIMIT_MAX) || 3,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  keyGenerator: (req) => {
    const email = (req.body && req.body.email ? String(req.body.email) : '').toLowerCase();
    return email ? `${ipKeyGenerator(req)}:${email}` : ipKeyGenerator(req);
  },
  handler: handler('Too many password reset attempts, please try again later.'),
});

module.exports = {
  globalRateLimiter,
  authRateLimiter,
  passwordResetRateLimiter,
  // Backwards-compatible alias used by older imports.
  rateLimiter: globalRateLimiter,
};
