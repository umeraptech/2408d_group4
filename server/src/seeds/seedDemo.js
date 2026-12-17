require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { logger } = require('../config/logger');
const { seedAll } = require('./seedAdmin');
const RoomType = require('../models/RoomType');
const Room = require('../models/Room');
const User = require('../models/User');
const Reservation = require('../models/Reservation');
const Invoice = require('../models/Invoice');
const { loadTaxConfig } = require('../services/invoiceService');

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function addDays(d, n) {
  return new Date(d.getTime() + n * 24 * 60 * 60 * 1000);
}

/**
 * Idempotent demo-data seed: a "Demo Deluxe" room type, six floor-9 rooms
 * (9001–9006) covering every status, a checked-in demo reservation today,
 * and a matching paid invoice. Safe to run repeatedly — existing records
 * are reused, never duplicated.
 */
async function seedDemoData() {
  let roomType = await RoomType.findOne({ name: 'Demo Deluxe' });
  if (!roomType) {
    roomType = await RoomType.create({
      name: 'Demo Deluxe',
      category: 'deluxe',
      basePrice: 420,
      capacity: 2,
      bedConfiguration: 'king',
      size: 45,
      amenities: ['Wi-Fi', 'City view', 'Rain shower', 'Minibar'],
      isActive: true,
    });
    logger.info('Demo room type seeded: Demo Deluxe ($420)');
  }

  const roomSpecs = [
    { roomNumber: '9001', status: 'occupied' },
    { roomNumber: '9002', status: 'occupied' },
    { roomNumber: '9003', status: 'occupied' },
    { roomNumber: '9004', status: 'cleaning' },
    { roomNumber: '9005', status: 'maintenance' },
    { roomNumber: '9006', status: 'available' },
  ];
  const rooms = {};
  for (const spec of roomSpecs) {
    let room = await Room.findOne({ roomNumber: spec.roomNumber });
    if (!room) {
      room = await Room.create({ ...spec, roomType: roomType._id, floor: 9 });
      logger.info(`Demo room seeded: ${spec.roomNumber} (${spec.status})`);
    }
    rooms[spec.roomNumber] = room;
  }

  // Showcase room types for the public rooms page (template parity: 6 types).
  const showcaseTypes = [
    {
      name: 'Deluxe King',
      category: 'Deluxe',
      description: 'Elegant room with king bed, city view, and marble bathroom.',
      basePrice: 420,
      capacity: 2,
      bedConfiguration: '1 King',
      size: 45,
      amenities: ['Wi-Fi', 'City view', 'Rain shower', 'Minibar', 'Smart TV'],
      images: [{ url: '/img/rooms/1.jpg', publicId: '', caption: 'Deluxe King' }],
      isActive: true,
    },
    {
      name: 'Executive Suite',
      category: 'Executive',
      description: 'Spacious suite with separate living area and panoramic views.',
      basePrice: 680,
      capacity: 3,
      bedConfiguration: '1 King + Sofa bed',
      size: 65,
      amenities: ['Wi-Fi', 'City view', 'Living area', 'Minibar', 'Espresso machine', 'Smart TV'],
      images: [{ url: '/img/rooms/2.jpg', publicId: '', caption: 'Executive Suite' }],
      isActive: true,
    },
    {
      name: 'Royal Suite',
      category: 'Signature',
      description: 'Top-floor suite with panoramic skyline views and butler service.',
      basePrice: 1250,
      capacity: 4,
      bedConfiguration: '1 King + Lounge',
      size: 95,
      amenities: ['Wi-Fi', 'Skyline view', 'Private butler', 'Minibar', 'Espresso machine', 'Walk-in shower', 'Smart climate'],
      images: [{ url: '/img/rooms/3.jpg', publicId: '', caption: 'Royal Suite' }],
      isActive: true,
    },
    {
      name: 'Deluxe Twin',
      category: 'Deluxe',
      description: 'Comfortable room with two single beds, ideal for friends or family.',
      basePrice: 380,
      capacity: 2,
      bedConfiguration: '2 Single',
      size: 40,
      amenities: ['Wi-Fi', 'City view', 'Rain shower', 'Minibar', 'Smart TV'],
      images: [{ url: '/img/rooms/4.jpg', publicId: '', caption: 'Deluxe Twin' }],
      isActive: true,
    },
    {
      name: 'Corner Executive Suite',
      category: 'Executive',
      description: 'Corner suite with dual-aspect views and enhanced living space.',
      basePrice: 720,
      capacity: 3,
      bedConfiguration: '1 King',
      size: 70,
      amenities: ['Wi-Fi', 'Corner view', 'Living area', 'Minibar', 'Espresso machine', 'Smart TV'],
      images: [{ url: '/img/rooms/5.jpg', publicId: '', caption: 'Corner Executive Suite' }],
      isActive: true,
    },
    {
      name: 'Presidential Villa',
      category: 'Signature',
      description: 'Two-bedroom villa with private terrace, butler, and dedicated concierge.',
      basePrice: 1800,
      capacity: 6,
      bedConfiguration: '2 Bedrooms',
      size: 180,
      amenities: ['Wi-Fi', 'Private terrace', 'Butler service', 'Private chef on request', 'Minibar', 'Espresso machine', 'Pool access'],
      images: [{ url: '/img/rooms/6.jpg', publicId: '', caption: 'Presidential Villa' }],
      isActive: true,
    },
  ];

  for (const rt of showcaseTypes) {
    const exists = await RoomType.findOne({ name: rt.name });
    if (!exists) {
      await RoomType.create(rt);
      logger.info(`Room type seeded: ${rt.name} ($${rt.basePrice})`);
    }
  }

  // Sample rooms: 3 per showcase type on different floors.
  const floors = [1, 2, 3, 4, 5];
  let showcaseRoomNumber = 100;
  for (const rt of showcaseTypes) {
    const type = await RoomType.findOne({ name: rt.name });
    if (!type) continue;
    for (let i = 0; i < 3; i++) {
      const num = String(showcaseRoomNumber++);
      const exists = await Room.findOne({ roomNumber: num });
      if (!exists) {
        await Room.create({
          roomNumber: num,
          roomType: type._id,
          floor: floors[i % floors.length],
          status: 'available',
        });
      }
    }
  }

  const guest = await User.findOne({ email: 'demo.guest@luxurystay.com' });
  if (!guest) {
    logger.warn('Demo guest not found (run seedAdmin first); skipping reservation/invoice.');
    return { roomType, rooms };
  }

  const today = startOfDay(new Date());
  let reservation = await Reservation.findOne({ guest: guest._id, room: rooms['9001']._id, status: 'checked_in' });
  if (!reservation) {
    reservation = await Reservation.create({
      guest: guest._id,
      room: rooms['9001']._id,
      roomType: roomType._id,
      checkIn: today,
      checkOut: addDays(today, 3),
      guests: 2,
      priceAtBooking: roomType.basePrice,
      source: 'website',
      status: 'checked_in',
    });
    logger.info(`Demo reservation seeded: ${reservation.bookingId} (room 9001, checked in)`);
  }

  let invoice = await Invoice.findOne({ reservation: reservation._id });
  if (!invoice) {
    const tax = await loadTaxConfig();
    invoice = await Invoice.create({
      reservation: reservation._id,
      guest: guest._id,
      status: 'paid',
      taxRate: tax.taxRate,
      serviceChargeRate: tax.serviceChargeRate,
      cityTaxAmount: tax.cityTaxPerNight,
      lineItems: [
        {
          description: `Demo Deluxe — ${reservation.nights || 3} night(s)`,
          category: 'room',
          quantity: reservation.nights || 3,
          unitPrice: roomType.basePrice,
        },
      ],
      payments: [
        {
          amount: roomType.basePrice,
          method: 'card',
          transactionId: 'DEMO-PAYMENT-1',
          paidAt: new Date(),
        },
      ],
    });
    logger.info(`Demo invoice seeded: ${invoice.invoiceNumber} (paid)`);
  }

  return { roomType, rooms, reservation, invoice };
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await seedAll();
      await seedDemoData();
      logger.info('Demo seed complete.');
    } catch (err) {
      logger.error(`Demo seed failed: ${err.message}`);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  })();
}

module.exports = { seedDemoData };
