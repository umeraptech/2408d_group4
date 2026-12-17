const mongoose = require('mongoose');

const roomTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Room type name is required'],
      unique: true,
      trim: true,
      maxlength: 80,
    },
    category: { type: String, trim: true, maxlength: 50 },
    description: { type: String, trim: true, default: '' },
    basePrice: {
      type: Number,
      required: [true, 'Base price is required'],
      min: [0, 'Base price cannot be negative'],
    },
    capacity: { type: Number, default: 2, min: [1, 'Capacity must be at least 1'] },
    bedConfiguration: { type: String, trim: true, default: '' },
    size: { type: Number, min: 0, default: 0 },
    amenities: [{ type: String, trim: true }],
    images: [
      {
        url: { type: String, default: '' },
        publicId: { type: String, default: '' },
        caption: { type: String, default: '' },
      },
    ],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

roomTypeSchema.virtual('primaryImage').get(function getPrimaryImage() {
  return this.images && this.images.length ? this.images[0].url : '';
});
roomTypeSchema.set('toJSON', { virtuals: true });
roomTypeSchema.set('toObject', { virtuals: true });

module.exports = mongoose.models.RoomType || mongoose.model('RoomType', roomTypeSchema);
