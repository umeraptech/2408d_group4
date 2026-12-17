const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema(
  {
    property: {
      name: { type: String, default: 'LuxuryStay Hospitality - Downtown', trim: true },
      address: { type: String, default: '', trim: true },
      phone: { type: String, default: '', trim: true },
      email: { type: String, default: '', trim: true },
      starRating: { type: Number, default: 5, min: 1, max: 5 },
      currency: { type: String, default: 'USD', trim: true },
      checkInTime: { type: String, default: '14:00', trim: true },
      checkOutTime: { type: String, default: '12:00', trim: true },
    },
    taxes: {
      roomTaxPct: { type: Number, default: 12, min: 0 },
      serviceChargePct: { type: Number, default: 5, min: 0 },
      cityTaxPerNight: { type: Number, default: 3, min: 0 },
    },
    policies: {
      cancellationHours: { type: Number, default: 48, min: 0 },
      lateCheckoutFee: { type: Number, default: 50, min: 0 },
      noShowFee: { type: Number, default: 100, min: 0 },
      smokingAllowed: { type: Boolean, default: false },
      petsAllowed: { type: Boolean, default: false },
    },
    integrations: {
      stripe: {
        connected: { type: Boolean, default: false },
        apiKey: { type: String, default: '' },
      },
      bookingCom: { connected: { type: Boolean, default: false } },
      twilio: {
        connected: { type: Boolean, default: false },
        sid: { type: String, default: '' },
        token: { type: String, default: '' },
      },
      mailgun: { connected: { type: Boolean, default: false } },
    },
    notifications: {
      newBookingAlert: { type: Boolean, default: true },
      maintenanceAlert: { type: Boolean, default: true },
      lowRatingAlert: { type: Boolean, default: true },
      dailyReportEmail: { type: Boolean, default: false },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

settingSchema.pre('validate', async function enforceSingleton() {
  const others = await this.constructor.countDocuments({ _id: { $ne: this._id } });
  if (others > 0) {
    this.invalidate('property.name', 'Only one settings document is allowed');
  }
});

settingSchema.statics.getDocument = async function getDocument() {
  let doc = await this.findOne().sort('-createdAt');
  if (!doc) doc = await this.create({});
  return doc;
};

settingSchema.statics.getSettings = async function getSettings() {
  return this.getDocument();
};

module.exports = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
