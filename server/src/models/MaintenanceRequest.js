const mongoose = require('mongoose');
const Counter = require('./Counter');

const AREAS = ['room', 'lobby', 'restaurant', 'spa', 'pool', 'elevator', 'other'];
const CATEGORIES = ['electrical', 'plumbing', 'hvac', 'furniture', 'other'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const STATUSES = ['open', 'in_progress', 'resolved', 'unresolved'];

const maintenanceRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, trim: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    area: { type: String, enum: AREAS, default: 'room' },
    issue: { type: String, required: [true, 'Issue description is required'], trim: true, maxlength: 500 },
    category: { type: String, enum: CATEGORIES, default: 'other' },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    status: { type: String, enum: STATUSES, default: 'open' },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reportedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date },
    resolutionNotes: { type: String, trim: true, default: '' },
    resolutionTimeMinutes: { type: Number },
  },
  { timestamps: true }
);

maintenanceRequestSchema.index({ requestNumber: 1 }, { unique: true, sparse: true });
maintenanceRequestSchema.index({ room: 1, status: 1 });
maintenanceRequestSchema.index({ status: 1, priority: 1 });

maintenanceRequestSchema.pre('validate', async function generateRequestNumber() {
  if (!this.requestNumber) {
    const year = new Date().getFullYear();
    const seq = await Counter.next(`maintenance-${year}`);
    this.requestNumber = `MNT-${year}-${String(seq).padStart(4, '0')}`;
  }
  if (!this.reportedAt) this.reportedAt = new Date();
});

maintenanceRequestSchema.pre('save', function computeResolution() {
  if (this.status === 'resolved' && this.isModified('status')) {
    this.resolvedAt = new Date();
    const start = this.reportedAt || this.createdAt;
    if (start) {
      this.resolutionTimeMinutes = Math.max(
        0,
        Math.round((this.resolvedAt.getTime() - new Date(start).getTime()) / 60000)
      );
    }
  }
});

const MaintenanceRequest =
  mongoose.models.MaintenanceRequest || mongoose.model('MaintenanceRequest', maintenanceRequestSchema);
MaintenanceRequest.AREAS = AREAS;
MaintenanceRequest.CATEGORIES = CATEGORIES;
MaintenanceRequest.PRIORITIES = PRIORITIES;
MaintenanceRequest.STATUSES = STATUSES;

module.exports = MaintenanceRequest;
module.exports.AREAS = AREAS;
module.exports.CATEGORIES = CATEGORIES;
module.exports.PRIORITIES = PRIORITIES;
module.exports.STATUSES = STATUSES;
