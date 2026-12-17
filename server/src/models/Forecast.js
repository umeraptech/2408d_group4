const mongoose = require('mongoose');

const forecastSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    predictedBookings: { type: Number, default: 0, min: 0 },
    predictedOccupancy: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

forecastSchema.index({ date: 1 }, { unique: true });

const Forecast = mongoose.models.Forecast || mongoose.model('Forecast', forecastSchema);
module.exports = Forecast;
