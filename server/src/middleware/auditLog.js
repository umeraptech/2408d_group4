function sanitize(value, depth = 0) {
  if (depth > 4 || value == null) return value ?? null;
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    Object.entries(value).forEach(([key, val]) => {
      if (/password|token|secret|apikey|api_key|code/i.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitize(val, depth + 1);
      }
    });
    return out;
  }
  return value;
}

function deriveEntity(req) {
  const segments = String(req._auditPath || req.path || '').split('/').filter(Boolean);
  if (segments[0] === 'api') segments.shift();
  const entity = segments[0] || '';
  const maybeId = segments[1];
  const entityId = req.params?.id || (maybeId && /^[a-f\d]{24}$/i.test(maybeId) ? maybeId : '');
  return { entity, entityId };
}

function createAuditLog(req, res) {
  const AuditLog = require('../models/AuditLog');
  const { entity, entityId } = deriveEntity(req);
  const action = `${req.method} ${(req.originalUrl || req.path || '').split('?')[0]}`;
  return AuditLog.create({
    actor: req.user?.id || null,
    action,
    entity,
    entityId,
    before: res.locals.auditBefore ?? null,
    after: {
      body: sanitize(req.body),
      params: sanitize(req.params),
      statusCode: res.statusCode,
    },
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
    at: new Date(),
  }).catch((err) => {
    require('../config/logger').logger.warn(`Audit log failed: ${err.message}`);
    return null;
  });
}

function auditLogger(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if ((req.path || '').startsWith('/health')) return next();
  req._auditPath = (req.originalUrl || req.path || '').split('?')[0];
  res.on('finish', () => {
    createAuditLog(req, res);
  });
  return next();
}

module.exports = { auditLogger, sanitize, createAuditLog };
