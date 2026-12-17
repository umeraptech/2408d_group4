const mongoose = require('mongoose');
const Counter = require('./Counter');

const STATUSES = ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'];
const SOURCES = ['website', 'google', 'booking.com', 'expedia', 'agent', 'walk_in'];
const PAYMENT_STATUSES = ['pending', 'partial', 'paid', 'refunded'];

const reservationServiceSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, default: 1, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, default: 0, min: 0 },
  },
  { _id: true }
);

const reservationSchema = new mongoose.Schema(
  {
    bookingId: { type: String, trim: true },
    guest: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    roomType: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomType', required: true },
    checkIn: { type: Date, required: [true, 'checkIn is required'] },
    checkOut: { type: Date, required: [true, 'checkOut is required'] },
    nights: { type: Number, default: 0, min: 0 },
    adults: { type: Number, default: 1, min: 1 },
    children: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: STATUSES, default: 'pending' },
    source: { type: String, enum: SOURCES, default: 'website' },
    specialRequests: { type: String, trim: true, default: '' },
    services: { type: [reservationServiceSchema], default: [] },
    priceAtBooking: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'pending' },
    checkedInAt: { type: Date },
    checkedOutAt: { type: Date },
    keyCode: { type: String, default: null }, // 6-digit digital room key, cleared on check-out
    keyIssuedAt: { type: Date, default: null },
    checkInReminderSent: { type: Boolean, default: false },
    checkOutReminderSent: { type: Boolean, default: false },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, trim: true, default: '' },
    confirmationSentAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

reservationSchema.index({ bookingId: 1 }, { unique: true, sparse: true });
reservationSchema.index({ guest: 1 });
reservationSchema.index({ room: 1, checkIn: 1, checkOut: 1 });
reservationSchema.index({ status: 1, checkIn: 1 });

reservationSchema.pre('validate', async function reservationPreValidate() {
  if (this.checkIn && this.checkOut) {
    const diffMs = this.checkOut.getTime() - this.checkIn.getTime();
    if (diffMs <= 0) {
      this.invalidate('checkOut', 'checkOut must be after checkIn');
    } else {
      this.nights = Math.round(diffMs / (24 * 60 * 60 * 1000));
    }
  }

  (this.services || []).forEach((service) => {
    service.total = Math.round((service.quantity || 1) * (service.unitPrice || 0) * 100) / 100;
  });

  if (!this.bookingId) {
    const year = new Date().getFullYear();
    const seq = await Counter.next(`booking-${year}`);
    this.bookingId = `LS-${year}-${String(seq).padStart(4, '0')}`;
  }
});

const Reservation = mongoose.models.Reservation || mongoose.model('Reservation', reservationSchema);
Reservation.STATUSES = STATUSES;
Reservation.SOURCES = SOURCES;

module.exports = Reservation;
module.exports.STATUSES = STATUSES;
module.exports.SOURCES = SOURCES;
