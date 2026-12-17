const Room = require('../models/Room');
const Reservation = require('../models/Reservation');
const Setting = require('../models/Setting');
const { ApiError } = require('../utils/errors');

const ACTIVE_STATUSES = ['pending', 'confirmed', 'checked_in'];

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function computeNights(checkIn, checkOut) {
  return Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / (24 * 60 * 60 * 1000));
}

function isToday(date) {
  const d = new Date(date);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

async function findConflicts(roomId, checkIn, checkOut, excludeReservationId) {
  const filter = {
    room: roomId,
    status: { $in: ACTIVE_STATUSES },
    checkIn: { $lt: new Date(checkOut) },
    checkOut: { $gt: new Date(checkIn) },
  };
  if (excludeReservationId) filter._id = { $ne: excludeReservationId };
  return Reservation.find(filter).select('_id bookingId checkIn checkOut status');
}

async function suggestAlternatives(checkIn, checkOut, roomTypeId, limit = 5) {
  const filter = { isActive: true };
  if (roomTypeId) filter.roomType = roomTypeId;
  const rooms = await Room.find(filter).populate('roomType').limit(50);

  const suggestions = [];
  for (const room of rooms) {
    if (suggestions.length >= limit) break;
    const conflicts = await findConflicts(room._id, checkIn, checkOut);
    if (!conflicts.length) suggestions.push(room);
  }
  return suggestions;
}

async function assertAvailable(roomId, checkIn, checkOut, excludeReservationId) {
  const conflicts = await findConflicts(roomId, checkIn, checkOut, excludeReservationId);
  if (conflicts.length) {
    const room = await Room.findById(roomId);
    const suggestions = await suggestAlternatives(checkIn, checkOut, room?.roomType);
    const err = new ApiError(
      409,
      'Room is not available for the selected dates',
      {
        suggestions: suggestions.map((r) => ({
          roomId: String(r._id),
          roomNumber: r.roomNumber,
          floor: r.floor,
          roomType: r.roomType ? { _id: String(r.roomType._id), name: r.roomType.name } : null,
        })),
      }
    );
    err.suggestions = suggestions;
    throw err;
  }
  return true;
}

async function loadTaxConfig() {
  const settings = await Setting.getDocument();
  return {
    taxRate: settings.taxes?.roomTaxPct ?? 0,
    serviceChargeRate: settings.taxes?.serviceChargePct ?? 0,
    cityTaxPerNight: settings.taxes?.cityTaxPerNight ?? 0,
    currency: settings.property?.currency || 'USD',
  };
}

async function calculatePrice({ roomType, checkIn, checkOut, services = [], settings }) {
  const cfg = settings || (await loadTaxConfig());
  const nights = computeNights(checkIn, checkOut);
  const priceAtBooking = round2(roomType.basePrice || 0);
  const roomAmount = round2(nights * priceAtBooking);
  const servicesAmount = round2(
    (services || []).reduce((sum, s) => sum + (s.quantity || 1) * (s.unitPrice || 0), 0)
  );
  const taxable = round2(roomAmount + servicesAmount);
  const taxAmount = round2((taxable * (cfg.taxRate || 0)) / 100);
  const serviceChargeAmount = round2((taxable * (cfg.serviceChargeRate || 0)) / 100);
  const cityTaxAmount = round2((cfg.cityTaxPerNight || 0) * nights);
  const totalAmount = round2(taxable + taxAmount + serviceChargeAmount + cityTaxAmount);

  return {
    nights,
    priceAtBooking,
    roomAmount,
    servicesAmount,
    subtotal: taxable,
    taxRate: cfg.taxRate || 0,
    taxAmount,
    serviceChargeRate: cfg.serviceChargeRate || 0,
    serviceChargeAmount,
    cityTaxAmount,
    totalAmount,
  };
}

module.exports = {
  ACTIVE_STATUSES,
  computeNights,
  isToday,
  findConflicts,
  suggestAlternatives,
  assertAvailable,
  calculatePrice,
  loadTaxConfig,
};
