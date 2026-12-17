jest.setTimeout(120000);

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');

const app = require('../src/app');
const User = require('../src/models/User');
const Room = require('../src/models/Room');
const RoomType = require('../src/models/RoomType');
const Reservation = require('../src/models/Reservation');
const Invoice = require('../src/models/Invoice');
const { signAccessToken } = require('../src/utils/jwt');
const { invalidateReportCache } = require('../src/services/reportCache');
const { generateForecast } = require('../src/services/forecastService');
const Forecast = require('../src/models/Forecast');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TYPE_NAME = `Reports Type ${suffix}`;
const ADMIN_EMAIL = `rep.admin${suffix}@luxurystay.com`;
const RECEPTION_EMAIL = `rep.reception${suffix}@example.org`;
const GUEST_EMAIL = `rep.guest${suffix}@gmail.com`;

let adminToken, receptionToken, guestToken;
let adminUser, guestUser, roomType;
let rooms = [];

function testUri() {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  return String(process.env.MONGO_URI).replace('/luxurystay?', '/luxurystay_test?');
}

function daysFromNow(days, hour = 15) {
  const d = new Date(Date.now() + days * 24 * 3600 * 1000);
  d.setHours(hour, 0, 0, 0);
  return d;
}

function localDateKey(d = new Date()) {
  const date = new Date(d);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

beforeAll(async () => {
  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 10000 });
  const emails = [ADMIN_EMAIL, RECEPTION_EMAIL, GUEST_EMAIL];
  const old = await User.find({ email: { $in: emails } }).select('_id');
  await Invoice.deleteMany({ guest: { $in: old.map((u) => u._id) } });
  await Reservation.deleteMany({ guest: { $in: old.map((u) => u._id) } });
  await User.deleteMany({ email: { $in: emails } });
  await Room.deleteMany({ roomNumber: { $regex: `^RP${suffix.slice(-6)}` } });
  await RoomType.deleteMany({ name: TYPE_NAME });

  adminUser = await User.create({ firstName: 'Rep', lastName: 'Admin', email: ADMIN_EMAIL, password: 'AdminPass!2025', role: 'admin', isEmailVerified: true });
  const reception = await User.create({ firstName: 'Rep', lastName: 'Reception', email: RECEPTION_EMAIL, password: 'Reception!2025', role: 'staff', staffRole: 'receptionist', isEmailVerified: true });
  guestUser = await User.create({ firstName: 'Rita', lastName: 'Guest', email: GUEST_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true, country: 'Testlandia' });

  adminToken = signAccessToken(adminUser);
  receptionToken = signAccessToken(reception);
  guestToken = signAccessToken(guestUser);

  roomType = await RoomType.create({ name: TYPE_NAME, category: 'Deluxe', basePrice: 100, capacity: 4 });
  for (let i = 0; i < 5; i += 1) {
    rooms.push(await Room.create({
      roomNumber: `RP${suffix.slice(-6)}${i}`,
      roomType: roomType._id,
      floor: 1,
      status: i === 0 ? 'occupied' : 'available',
    }));
  }

  // 50 reservations: sources website x30, booking.com x20 spread over last 28 days
  const reservations = [];
  for (let i = 0; i < 50; i += 1) {
    reservations.push({
      guest: guestUser._id,
      room: rooms[i % rooms.length]._id,
      roomType: roomType._id,
      checkIn: daysFromNow(-(i % 20), 15),
      checkOut: daysFromNow(-(i % 20) + 2, 11),
      status: i === 0 ? 'checked_in' : 'confirmed',
      source: i < 30 ? 'website' : 'booking.com',
      priceAtBooking: 100,
      totalAmount: 200,
      checkedInAt: i === 0 ? daysFromNow(0, 10) : undefined,
      createdBy: adminUser._id,
    });
  }
  // reservation createdAt defaults to now; backdate createdAt for realism via insertMany then update
  const inserted = await Reservation.insertMany(reservations);
  for (let i = 0; i < inserted.length; i += 1) {
    await Reservation.updateOne({ _id: inserted[i]._id }, { createdAt: daysFromNow(-(i % 28), 12) });
  }

  // 20 paid invoices with payments today: amounts 50..69 (sum known), linked to first 20 reservations
  for (let i = 0; i < 20; i += 1) {
    const amount = 50 + i;
    await Invoice.create({
      reservation: inserted[i]._id,
      guest: guestUser._id,
      issuedAt: daysFromNow(0, 9),
      lineItems: [{ description: 'Room', category: 'room', quantity: 1, unitPrice: amount }],
      taxRate: 0,
      serviceChargeRate: 0,
      cityTaxAmount: 0,
      status: 'paid',
      payments: [{ amount, method: 'card', paidAt: daysFromNow(0, 10) }],
    });
  }
  // extra guests for demographics
  await User.create({ firstName: 'Demo', lastName: 'Two', email: `rep.two${suffix}@gmail.com`, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true, country: 'Testlandia' });
  await User.create({ firstName: 'Demo', lastName: 'Three', email: `rep.three${suffix}@gmail.com`, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true, country: 'Elsewhere' });

  invalidateReportCache();
});

afterAll(async () => {
  const users = await User.find({
    email: { $in: [ADMIN_EMAIL, RECEPTION_EMAIL, GUEST_EMAIL, `rep.two${suffix}@gmail.com`, `rep.three${suffix}@gmail.com`] },
  }).select('_id');
  await Invoice.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await Reservation.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await Room.deleteMany({ roomNumber: { $regex: `^RP${suffix.slice(-6)}` } });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await User.deleteMany({ _id: { $in: users.map((u) => u._id) } });
  await mongoose.disconnect();
});

describe('GET /api/reports/dashboard', () => {
  it('requires staff authorization (guest 403, unauthenticated 401)', async () => {
    const guestRes = await request(app).get('/api/reports/dashboard').set('Authorization', `Bearer ${guestToken}`);
    expect(guestRes.status).toBe(403);
    const anon = await request(app).get('/api/reports/dashboard');
    expect(anon.status).toBe(401);
  });

  it('KPIs match manual DB calculations', async () => {
    const res = await request(app).get('/api/reports/dashboard').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.kpis.todaysRevenue).toBeGreaterThanOrEqual(1190); // seeded 50..69 sum = 1190
    expect(data.kpis.checkInsToday).toBeGreaterThanOrEqual(1);
    expect(typeof data.kpis.occupancy).toBe('number');
    expect(data.revenueLast7Days).toHaveLength(7);
    expect(data.revenueLast7Days[6].date).toBe(localDateKey());
    expect(data.revenueLast7Days[6].revenue).toBeGreaterThanOrEqual(1190);
    expect(data.roomStatus).toMatchObject({
      occupied: expect.any(Number),
      available: expect.any(Number),
      cleaning: expect.any(Number),
      maintenance: expect.any(Number),
    });
    expect(Array.isArray(data.todaysActivity)).toBe(true);
    expect(Array.isArray(data.arrivalsDeparturesToday)).toBe(true);

    // manual occupancy check
    const total = await Room.countDocuments({ isActive: true });
    const occupied = await Room.countDocuments({ status: 'occupied', isActive: true });
    const expectedOcc = Math.round((occupied / total) * 1000) / 10;
    expect(data.kpis.occupancy).toBe(expectedOcc);

    // receptionist is blocked from dashboard KPIs (403); admin gets cached KPIs
    const denied = await request(app).get('/api/reports/dashboard').set('Authorization', `Bearer ${receptionToken}`);
    expect(denied.status).toBe(403);
    const res2 = await request(app).get('/api/reports/dashboard').set('Authorization', `Bearer ${adminToken}`);
    expect(res2.status).toBe(200);
    expect(res2.body.data.kpis.todaysRevenue).toBe(data.kpis.todaysRevenue);
  });
});

describe('admin report endpoints match manual calculations', () => {
  it('revenue/monthly includes seeded payments this month', async () => {
    const year = new Date().getFullYear();
    const res = await request(app).get(`/api/reports/revenue/monthly?year=${year}`).set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.monthlyRevenue).toHaveLength(12);
    const month = new Date().getMonth() + 1;
    expect(res.body.data.monthlyRevenue[month - 1].revenue).toBeGreaterThanOrEqual(1190);

    const forbidden = await request(app).get(`/api/reports/revenue/monthly?year=${year}`).set('Authorization', `Bearer ${receptionToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('bookings/by-source percentages sum to ~100 and match manual counts', async () => {
    const res = await request(app).get('/api/reports/bookings/by-source').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const rows = res.body.data.bookingsBySource;
    const pctTotal = rows.reduce((s, r) => s + r.percentage, 0);
    expect(pctTotal).toBeGreaterThanOrEqual(99.5);
    expect(pctTotal).toBeLessThanOrEqual(100.5);

    const manual = await Reservation.aggregate([{ $group: { _id: '$source', count: { $sum: 1 } } }]);
    const manualMap = Object.fromEntries(manual.map((m) => [m._id, m.count]));
    rows.forEach((r) => expect(r.count).toBe(manualMap[r.source]));
    // seeded distribution present relative to global totals
    expect(rows.find((r) => r.source === 'website').count).toBeGreaterThanOrEqual(30);
  });

  it('revenue/by-room-type contains seeded type with expected revenue 1190', async () => {
    const res = await request(app).get('/api/reports/revenue/by-room-type').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const row = res.body.data.revenueByRoomType.find((r) => r.roomType === TYPE_NAME);
    expect(row).toBeTruthy();
    expect(round2(row.revenue)).toBe(1190);
    expect(typeof row.percentage).toBe('number');
  });

  it('guest demographics grouped by country', async () => {
    const res = await request(app).get('/api/reports/guests/demographics').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const testlandia = res.body.data.demographics.find((d) => d.region === 'Testlandia');
    expect(testlandia.count).toBeGreaterThanOrEqual(2);
  });

  it('occupancy/trend returns 30 days ending today', async () => {
    const res = await request(app).get('/api/reports/occupancy/trend?days=30').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.occupancyTrend).toHaveLength(30);
    expect(res.body.data.occupancyTrend[29].date).toBe(localDateKey());
    expect(typeof res.body.data.occupancyTrend[29].occupancyRate).toBe('number');
  });
});

describe('forecast service', () => {
  it('generateForecast produces 7 future days with numeric predictions', async () => {
    const forecasts = await generateForecast();
    expect(forecasts).toHaveLength(7);
    forecasts.forEach((f) => {
      expect(typeof f.predictedBookings).toBe('number');
      expect(typeof f.predictedOccupancy).toBe('number');
    });
    const stored = await Forecast.countDocuments({ date: { $gt: new Date() } });
    expect(stored).toBeGreaterThanOrEqual(7);
  });
});
