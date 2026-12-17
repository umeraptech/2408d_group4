const mongoose = require('mongoose');

const serviceChargeSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Service name is required'], trim: true, maxlength: 80 },
    category: { type: String, trim: true, default: '' },
    price: { type: Number, required: [true, 'Price is required'], min: 0 },
    isTaxable: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.models.ServiceCharge || mongoose.model('ServiceCharge', serviceChargeSchema);
