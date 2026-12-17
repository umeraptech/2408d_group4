const mongoose = require('mongoose');

const TASK_TYPES = ['checkout_clean', 'service_clean', 'turndown', 'deep_clean'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const STATUSES = ['pending', 'assigned', 'in_progress', 'completed', 'skipped'];

const housekeepingTaskSchema = new mongoose.Schema(
  {
    taskType: { type: String, enum: TASK_TYPES, required: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    status: { type: String, enum: STATUSES, default: 'pending' },
    notes: { type: String, trim: true, default: '' },
    reportedIssues: { type: [String], default: [] },
    startedAt: { type: Date },
    completedAt: { type: Date },
    durationMinutes: { type: Number },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

housekeepingTaskSchema.index({ room: 1, status: 1 });
housekeepingTaskSchema.index({ assignedTo: 1, status: 1 });
housekeepingTaskSchema.index({ status: 1, createdAt: -1 });

housekeepingTaskSchema.pre('save', function computeCompletion() {
  if (this.status === 'completed' && this.isModified('status')) {
    this.completedAt = new Date();
    const start = this.startedAt || this.createdAt;
    if (start) {
      this.durationMinutes = Math.max(0, Math.round((this.completedAt.getTime() - new Date(start).getTime()) / 60000));
    }
  }
});

const HousekeepingTask =
  mongoose.models.HousekeepingTask || mongoose.model('HousekeepingTask', housekeepingTaskSchema);
HousekeepingTask.TASK_TYPES = TASK_TYPES;
HousekeepingTask.PRIORITIES = PRIORITIES;
HousekeepingTask.STATUSES = STATUSES;

module.exports = HousekeepingTask;
module.exports.TASK_TYPES = TASK_TYPES;
module.exports.PRIORITIES = PRIORITIES;
module.exports.STATUSES = STATUSES;
