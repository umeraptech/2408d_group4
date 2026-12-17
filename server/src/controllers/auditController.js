const AuditLog = require('../models/AuditLog');
const ApiResponse = require('../utils/ApiResponse');
const { asyncHandler } = require('../utils/errors');

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const listAuditLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const filter = {};
  if (req.query.actor) filter.actor = req.query.actor;
  if (req.query.entity) filter.entity = req.query.entity;
  if (req.query.action) filter.action = new RegExp(escapeRegExp(req.query.action), 'i');
  if (req.query.from || req.query.to) {
    filter.at = {};
    if (req.query.from) filter.at.$gte = new Date(req.query.from);
    if (req.query.to) filter.at.$lte = new Date(req.query.to);
  }

  const [auditLogs, total] = await Promise.all([
    AuditLog.find(filter).populate('actor', 'firstName lastName email role staffRole').sort('-at').skip((page - 1) * limit).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { auditLogs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Audit logs retrieved'
    )
  );
});

module.exports = { listAuditLogs };
