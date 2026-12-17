const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true, trim: true },
    entity: { type: String, trim: true, default: '' },
    entityId: { type: String, trim: true, default: '' },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

auditLogSchema.index({ actor: 1, at: -1 });
auditLogSchema.index({ entity: 1, at: -1 });
auditLogSchema.index({ at: -1 });

module.exports = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
