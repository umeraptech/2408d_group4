const mongoose = require('mongoose');

const SERVICE_TYPES = [
  'room_service',
  'wake_up_call',
  'transportation',
  'spa_booking',
  'late_checkout',
  'extra_pillows',
  'other',
];
const STATUSES = ['requested', 'confirmed', 'in_progress', 'completed', 'cancelled'];

const serviceRequestSchema = new mongoose.Schema(
  {
    guest: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reservation: { type: mongoose.Schema.Types.ObjectId, ref: 'Reservation', default: null },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    serviceType: { type: String, enum: SERVICE_TYPES, required: true },
    details: { type: String, trim: true, default: '', maxlength: 1000 },
    requestedFor: { type: Date, default: Date.now },
    status: { type: String, enum: STATUSES, default: 'requested' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    requestedAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

serviceRequestSchema.index({ guest: 1, status: 1 });
serviceRequestSchema.index({ status: 1, requestedFor: 1 });

const ServiceRequest = mongoose.models.ServiceRequest || mongoose.model('ServiceRequest', serviceRequestSchema);
ServiceRequest.SERVICE_TYPES = SERVICE_TYPES;
ServiceRequest.STATUSES = STATUSES;
module.exports = ServiceRequest;
module.exports.SERVICE_TYPES = SERVICE_TYPES;
module.exports.STATUSES = STATUSES;
