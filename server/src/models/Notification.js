const mongoose = require('mongoose');

const TYPES = [
  'booking',
  'check_in',
  'check_out',
  'maintenance',
  'housekeeping',
  'feedback',
  'payment',
  'system',
];

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    recipientRole: { type: String, trim: true, default: null },
    type: { type: String, enum: TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, default: '', trim: true, maxlength: 1000 },
    link: { type: String, default: '', trim: true },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ recipient: 1, isRead: 1 });
notificationSchema.index({ recipientRole: 1, isRead: 1 });
notificationSchema.index({ createdAt: -1 });

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
Notification.TYPES = TYPES;
module.exports = Notification;
module.exports.TYPES = TYPES;
