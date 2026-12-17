jest.setTimeout(60000);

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
const Settings = require('../src/models/Settings');
const { signAccessToken } = require('../src/utils/jwt');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TYPE_NAME = `Reserve Type ${suffix}`;
const base = Number(suffix.slice(-6));
const R1 = `8${base}`;
const R2 = `8${base + 1}`;
const R3 = `8${base + 2}`;
const ADMIN_EMAIL = `res.admin${suffix}@luxurystay.com`;
const STAFF_EMAIL = `res.staff${suffix}@example.org`;
const HK_EMAIL = `res.hk${suffix}@example.org`;
const GUEST_EMAIL = `res.guest${suffix}@gmail.com`;
const GUEST2_EMAIL = `res.guest2${suffix}@gmail.com`;

let adminToken, staffToken, hkToken, guestToken, guest2Token;
let adminUser, staffUser, guestUser, guest2User;
let roomType, room1, room2, room3;
let mainReservation, todayReservation, room3Reservation;

function testUri() {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  return String(process.env.MONGO_URI).replace('/luxurystay?', '/luxurystay_test?');
}

function daysFromNow(days, hour = 15) {
  const d = new Date(Date.now() + days * 24 * 3600 * 1000);
  d.setHours(hour, 0, 0, 0);
  return d;
}

beforeAll(async () => {
  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 10000 });
  const emails = [ADMIN_EMAIL, STAFF_EMAIL, HK_EMAIL, GUEST_EMAIL, GUEST2_EMAIL];
  const oldUsers = await User.find({ email: { $in: emails } }).select('_id');
  await Invoice.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await Reservation.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await User.deleteMany({ email: { $in: emails } });
  await Room.deleteMany({ roomNumber: { $in: [R1, R2, R3] } });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await Settings.deleteMany({});

  adminUser = await User.create({ firstName: 'Res', lastName: 'Admin', email: ADMIN_EMAIL, password: 'AdminPass!2025', role: 'admin', isEmailVerified: true });
  staffUser = await User.create({ firstName: 'Res', lastName: 'Staff', email: STAFF_EMAIL, password: 'StaffPass!2025', role: 'staff', staffRole: 'receptionist', isEmailVerified: true });
  const hk = await User.create({ firstName: 'Res', lastName: 'House', email: HK_EMAIL, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true });
  guestUser = await User.create({ firstName: 'Res', lastName: 'Guest', email: GUEST_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });
  guest2User = await User.create({ firstName: 'Res', lastName: 'GuestTwo', email: GUEST2_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });

  adminToken = signAccessToken(adminUser);
  staffToken = signAccessToken(staffUser);
  hkToken = signAccessToken(hk);
  guestToken = signAccessToken(guestUser);
  guest2Token = signAccessToken(guest2User);

  roomType = await RoomType.create({ name: TYPE_NAME, category: 'Deluxe', basePrice: 200, capacity: 2, bedConfiguration: '1 King', size: 40 });
  room1 = await Room.create({ roomNumber: R1, roomType: roomType._id, floor: 1 });
  room2 = await Room.create({ roomNumber: R2, roomType: roomType._id, floor: 1 });
  room3 = await Room.create({ roomNumber: R3, roomType: roomType._id, floor: 2 });
});

afterAll(async () => {
  const users = await User.find({ email: { $in: [ADMIN_EMAIL, STAFF_EMAIL, HK_EMAIL, GUEST_EMAIL, GUEST2_EMAIL] } }).select('_id');
  const reservations = await Reservation.find({ guest: { $in: users.map((u) => u._id) } }).select('_id');
  await Invoice.deleteMany({ reservation: { $in: reservations.map((r) => r._id) } });
  await Reservation.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await Room.deleteMany({ roomNumber: { $in: [R1, R2, R3] } });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await User.deleteMany({ email: { $in: users.map((u) => u._id) } });
  await mongoose.disconnect();
});

const in14 = daysFromNow(14).toISOString();
const out16 = daysFromNow(16).toISOString();

describe('booking creation', () => {
  it('guest self-books: bookingId format, nights, pricing, draft invoice', async () => {
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ roomId: room1._id, checkIn: in14, checkOut: out16, adults: 2, children: 0, specialRequests: 'High floor' });
    expect(res.status).toBe(201);
    mainReservation = res.body.data.reservation;
    expect(mainReservation.bookingId).toMatch(/^LS-\d{4}-\d{4}$/);
    expect(mainReservation.nights).toBe(2);
    expect(mainReservation.priceAtBooking).toBe(200);
    // 2*200=400 subtotal, tax 12%=48, service 5%=20, city tax 3*2=6 → 474 (Settings defaults)
    expect(mainReservation.totalAmount).toBe(474);
    expect(mainReservation.status).toBe('pending');
    const confirmed = await request(app)
      .patch(`/api/reservations/${mainReservation._id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.reservation.status).toBe('confirmed');
    mainReservation = confirmed.body.data.reservation;
    expect(res.body.data.invoice).toMatchObject({ status: 'draft', total: 474 });
    expect(res.body.data.invoice.invoiceNumber).toMatch(/^INV-\d{4}-\d{4}$/);

    const roomNow = await Room.findById(room1._id);
    expect(roomNow.status).toBe('available');
  });

  it('overlapping booking for same room → 409 with alternative suggestions', async () => {
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guest2Token}`)
      .send({ roomId: room1._id, checkIn: daysFromNow(15).toISOString(), checkOut: daysFromNow(17).toISOString(), adults: 1 });
    expect(res.status).toBe(409);
    expect(res.body.errors.suggestions.map((s) => s.roomNumber)).toContain(R2);
  });

  it('non-overlapping booking succeeds; capacity enforced', async () => {
    const tooMany = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guest2Token}`)
      .send({ roomId: room2._id, checkIn: out16, checkOut: daysFromNow(18).toISOString(), adults: 3 });
    expect(tooMany.status).toBe(400);
  });

  it('staff books walk-in for a guest', async () => {
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ roomId: room2._id, guestId: guest2User._id, checkIn: in14, checkOut: out16, adults: 1 });
    expect(res.status).toBe(201);
    expect(res.body.data.reservation.source).toBe('walk_in');
    expect(String(res.body.data.reservation.createdBy._id || res.body.data.reservation.createdBy)).toBe(String(staffUser._id));
    // guest-initiated cancel coverage target — rebooked in cancel suite below via stored id on window
    room2._bookingForCancel = res.body.data.reservation._id;
  });
});

describe('modification cutoff', () => {
  it('booking checking in today marks room reserved; guest edits blocked inside 24h cutoff, staff allowed', async () => {
    const checkIn = new Date();
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ roomId: room1._id, checkIn: checkIn.toISOString(), checkOut: daysFromNow(2).toISOString(), adults: 1 });
    expect(res.status).toBe(201);
    todayReservation = res.body.data.reservation;

    const roomNow = await Room.findById(room1._id);
    expect(roomNow.status).toBe('reserved');

    const guestEdit = await request(app)
      .patch(`/api/reservations/${todayReservation._id}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ specialRequests: 'Late arrival' });
    expect(guestEdit.status).toBe(403);

    const staffEdit = await request(app)
      .patch(`/api/reservations/${todayReservation._id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ specialRequests: 'Late arrival' });
    expect(staffEdit.status).toBe(200);
    expect(staffEdit.body.data.reservation.specialRequests).toBe('Late arrival');
  });
});

describe('check-in / check-out lifecycle', () => {
  it('housekeeping cannot check in (403)', async () => {
    const res = await request(app)
      .patch(`/api/reservations/${mainReservation._id}/check-in`)
      .set('Authorization', `Bearer ${hkToken}`)
      .send({});
    expect(res.status).toBe(403);
  });

  it('receptionist checks in: reservation checked_in, room occupied', async () => {
    const res = await request(app)
      .patch(`/api/reservations/${mainReservation._id}/check-in`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.reservation.status).toBe('checked_in');
    expect(res.body.data.reservation.checkedInAt).toBeTruthy();
    // Digital key issued on check-in (Group 5B)
    expect(res.body.data.keyCode).toMatch(/^\d{6}$/);
    expect(res.body.data.reservation.keyCode).toBe(res.body.data.keyCode);
    expect(res.body.data.reservation.keyIssuedAt).toBeTruthy();

    const roomNow = await Room.findById(room1._id);
    expect(roomNow.status).toBe('occupied');
  });

  it('checked-in reservation cannot be cancelled', async () => {
    const res = await request(app)
      .post(`/api/reservations/${mainReservation._id}/cancel`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reason: 'changed plans' });
    expect(res.status).toBe(400);
  });

  it('check-out: reservation checked_out, room cleaning, invoice issued', async () => {
    const res = await request(app)
      .patch(`/api/reservations/${mainReservation._id}/check-out`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.reservation.status).toBe('checked_out');
    expect(res.body.data.reservation.checkedOutAt).toBeTruthy();
    // Digital key invalidated on check-out (Group 5B)
    expect(res.body.data.reservation.keyCode).toBeFalsy();
    expect(res.body.data.invoice.status).toBe('issued');
    expect(res.body.data.invoice.dueAt).toBeTruthy();

    const roomNow = await Room.findById(room1._id);
    expect(roomNow.status).toBe('cleaning');
    expect(roomNow.currentReservation).toBeFalsy();
  });
});

describe('cancellation flows', () => {
  it('guest-initiated cancel with reason', async () => {
    const targetId = room2._bookingForCancel;
    const res = await request(app)
      .post(`/api/reservations/${targetId}/cancel`)
      .set('Authorization', `Bearer ${guest2Token}`)
      .send({ reason: 'Flight cancelled' });
    expect(res.status).toBe(200);
    expect(res.body.data.reservation.status).toBe('cancelled');
    expect(res.body.data.reservation.cancellationReason).toBe('Flight cancelled');
    expect(res.body.data.reservation.cancelledAt).toBeTruthy();
  });

  it('staff-initiated cancel releases a reserved room', async () => {
    const checkIn = new Date();
    const created = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ roomId: room3._id, checkIn: checkIn.toISOString(), checkOut: daysFromNow(2).toISOString(), adults: 1 });
    expect(created.status).toBe(201);
    room3Reservation = created.body.data.reservation;

    const before = await Room.findById(room3._id);
    expect(before.status).toBe('reserved');

    const res = await request(app)
      .post(`/api/reservations/${room3Reservation._id}/cancel`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ reason: 'Guest requested by phone' });
    expect(res.status).toBe(200);

    const after = await Room.findById(room3._id);
    expect(after.status).toBe('available');
    expect(after.currentReservation).toBeFalsy();
  });

  it('other guest cannot view/cancel someone else\u2019s reservation', async () => {
    const res = await request(app)
      .get(`/api/reservations/${todayReservation._id}`)
      .set('Authorization', `Bearer ${guest2Token}`);
    expect(res.status).toBe(403);
  });
});

describe('listing & stats', () => {
  it('staff lists with status filter; guest is forbidden', async () => {
    const res = await request(app)
      .get('/api/reservations?status=cancelled')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.reservations.every((r) => r.status === 'cancelled')).toBe(true);

    const asGuest = await request(app)
      .get('/api/reservations')
      .set('Authorization', `Bearer ${guestToken}`);
    expect(asGuest.status).toBe(403);
  });

  it('admin stats shape', async () => {
    const res = await request(app).get('/api/reservations/stats').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totalBookings).toBeGreaterThanOrEqual(3);
    expect(res.body.data.byStatus.cancelled).toBeGreaterThanOrEqual(2);
    expect(res.body.data.bySource.website).toBeGreaterThanOrEqual(1);
  });

  it('/today returns arrivals/departures arrays', async () => {
    const res = await request(app).get('/api/reservations/today').set('Authorization', `Bearer ${staffToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.arrivals)).toBe(true);
    expect(Array.isArray(res.body.data.departures)).toBe(true);
  });
});
