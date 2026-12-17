const mongoose = require('mongoose');

const ROOM_STATUSES = ['available', 'occupied', 'cleaning', 'maintenance', 'reserved'];

const roomSchema = new mongoose.Schema(
  {
    roomNumber: {
      type: String,
      required: [true, 'Room number is required'],
      trim: true,
      maxlength: 20,
    },
    roomType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RoomType',
      required: [true, 'Room type is required'],
    },
    floor: { type: Number, required: [true, 'Floor is required'] },
    status: { type: String, enum: ROOM_STATUSES, default: 'available' },
    currentReservation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      default: null,
    },
    lastCleanedAt: { type: Date },
    lastMaintenanceAt: { type: Date },
    notes: { type: String, trim: true, default: '' },
    image: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
      caption: { type: String, default: '' },
      _id: false,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

roomSchema.index({ roomNumber: 1 }, { unique: true });
roomSchema.index({ floor: 1 });
roomSchema.index({ status: 1, roomType: 1 });

roomSchema.post('init', function rememberStatus() {
  this._loadedStatus = this.status;
});

roomSchema.pre('save', function roomStatusGuards() {
  if (this.isNew) {
    this._loadedStatus = this.status;
    return;
  }

  const previous = this._loadedStatus;

  if (previous === 'occupied' && this.status === 'available') {
    this.status = 'cleaning';
  }

  if (this.isModified('status')) {
    if (this.status === 'maintenance') {
      this.lastMaintenanceAt = new Date();
    }
    if (this.status === 'available' && previous === 'cleaning') {
      this.lastCleanedAt = new Date();
    }
  }
});

roomSchema.post('save', function emitStatusChange(doc) {
  const previous = doc._loadedStatus;
  if (previous && previous !== doc.status) {
    try {
      const { emitRoomStatusChanged } = require('../services/socketService');
      emitRoomStatusChanged({
        roomId: String(doc._id),
        roomNumber: doc.roomNumber,
        oldStatus: previous,
        newStatus: doc.status,
      });
    } catch (err) {
      require('../config/logger').logger.error(`Failed to emit room status change: ${err.message}`);
    }
    doc._loadedStatus = doc.status;
  }
});

const Room = mongoose.models.Room || mongoose.model('Room', roomSchema);
Room.ROOM_STATUSES = ROOM_STATUSES;

module.exports = Room;
module.exports.ROOM_STATUSES = ROOM_STATUSES;
