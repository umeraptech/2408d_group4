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
const HousekeepingTask = require('../src/models/HousekeepingTask');
const ServiceRequest = require('../src/models/ServiceRequest');
const { runBookingReminders } = require('../src/jobs/bookingReminders');
const { findBestStaffMember } = require('../src/services/autoAssignService');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const emails = {
  admin: `feat.admin${suffix}@luxurystay.com`,
  guest: `feat.guest${suffix}@example.com`,
  hkA: `feat.hka${suffix}@example.org`,
  hkB: `feat.hkb${suffix}@example.org`,
  hkOff: `feat.hkoff${suffix}@example.org`,
  receptionist: `feat.rec${suffix}@example.org`,
};
const ROOM_NUMBER = `F${suffix.slice(-6)}`;
const TYPE_NAME = `Feature Test ${suffix}`;

let adminToken, guestToken, adminUser, guestUser, hkA, hkB, hkOff, receptionist, roomType, room;

function testUri() {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  return String(process.env.MONGO_URI).replace('/luxurystay?', '/luxurystay_test?');
}

async function login(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

function hoursFromNow(h) {
  return new Date(Date.now() + h * 60 * 60 * 1000);
}

beforeAll(async () => {
  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 10000 });
  const old = await User.find({ email: { $in: Object.values(emails) } }).select('_id');
  await Reservation.deleteMany({ guest: { $in: old.map((u) => u._id) } });
  await User.deleteMany({ email: { $in: Object.values(emails) } });
  await Room.deleteMany({ roomNumber: ROOM_NUMBER });
  await RoomType.deleteMany({ name: TYPE_NAME });

  adminUser = await User.create({ firstName: 'Feat', lastName: 'Admin', email: emails.admin, password: 'AdminPass!2025', role: 'admin', isEmailVerified: true });
  guestUser = await User.create({ firstName: 'Feat', lastName: 'Guest', email: emails.guest, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true, rewardPoints: 100 });
  hkA = await User.create({ firstName: 'Busy', lastName: 'Hk', email: emails.hkA, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true, isOnDuty: true });
  hkB = await User.create({ firstName: 'Free', lastName: 'Hk', email: emails.hkB, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true, isOnDuty: true });
  hkOff = await User.create({ firstName: 'Off', lastName: 'Duty', email: emails.hkOff, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true, isOnDuty: false });
  receptionist = await User.create({ firstName: 'Rae', lastName: 'Ception', email: emails.receptionist, password: 'Reception!2025', role: 'staff', staffRole: 'receptionist', isEmailVerified: true, isOnDuty: true });

  adminToken = await login(emails.admin, 'AdminPass!2025');
  guestToken = await login(emails.guest, 'GuestPass!2025');

  roomType = await RoomType.create({ name: TYPE_NAME, category: 'Deluxe', basePrice: 200, capacity: 2 });
  room = await Room.create({ roomNumber: ROOM_NUMBER, roomType: roomType._id, floor: 3, status: 'available' });
});

afterAll(async () => {
  const users = await User.find({ email: { $in: Object.values(emails) } }).select('_id');
  const ids = users.map((u) => u._id);
  await ServiceRequest.deleteMany({ guest: { $in: ids } });
  await HousekeepingTask.deleteMany({ room: room._id });
  await Reservation.deleteMany({ guest: { $in: ids } });
  await Room.deleteMany({ _id: room._id });
  await RoomType.deleteMany({ _id: roomType._id });
  await User.deleteMany({ _id: { $in: ids } });
  await mongoose.disconnect();
});

describe('smart auto-assignment (Feature 7)', () => {
  beforeEach(async () => {
    await HousekeepingTask.deleteMany({ room: room._id });
  });

  it('picks the on-duty housekeeper with fewest active tasks, never off-duty', async () => {
    await HousekeepingTask.create({ taskType: 'service_clean', room: room._id, assignedTo: hkA._id, status: 'assigned', createdBy: adminUser._id });
    const best = await findBestStaffMember('housekeeping', 'HousekeepingTask');
    expect(String(best)).toBe(String(hkB._id));

    // Everyone busy: A has 1, B gets 2 -> A (fewest) wins; off-duty C never chosen.
    await HousekeepingTask.create({ taskType: 'service_clean', room: room._id, assignedTo: hkB._id, status: 'in_progress', createdBy: adminUser._id });
    await HousekeepingTask.create({ taskType: 'turndown', room: room._id, assignedTo: hkB._id, status: 'pending', createdBy: adminUser._id });
    const bestBusy = await findBestStaffMember('housekeeping', 'HousekeepingTask');
    expect(String(bestBusy)).toBe(String(hkA._id));
    expect(String(bestBusy)).not.toBe(String(hkOff._id));
  });

  it('check-out auto-assigns the cleaning task to the least-busy housekeeper', async () => {
    await HousekeepingTask.create({ taskType: 'deep_clean', room: room._id, assignedTo: hkA._id, status: 'assigned', createdBy: adminUser._id });

    const created = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ roomId: String(room._id), checkIn: hoursFromNow(1).toISOString(), checkOut: hoursFromNow(49).toISOString(), adults: 1 });
    expect(created.status).toBe(201);
    const reservationId = created.body.data.reservation._id;

    const checkedIn = await request(app)
      .patch(`/api/reservations/${reservationId}/check-in`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(checkedIn.status).toBe(200);

    const checkedOut = await request(app)
      .patch(`/api/reservations/${reservationId}/check-out`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(checkedOut.status).toBe(200);
    const task = checkedOut.body.data.housekeepingTask;
    expect(String(task.assignedTo?._id || task.assignedTo)).toBe(String(hkB._id));
    expect(task.status).toBe('assigned');

    // Guest service requests auto-assign by type.
    const roomService = await request(app)
      .post('/api/service-requests')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reservationId, serviceType: 'room_service', details: 'Club sandwich please' });
    expect(roomService.status).toBe(201);
    expect([String(hkA._id), String(hkB._id)]).toContain(String(roomService.body.data.serviceRequest.assignedTo._id));

    const transport = await request(app)
      .post('/api/service-requests')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reservationId, serviceType: 'transportation', details: 'Airport pickup 9am' });
    expect(transport.status).toBe(201);
    expect(String(transport.body.data.serviceRequest.assignedTo._id)).toBe(String(receptionist._id));
  });
});

describe('booking reminders (Feature 5)', () => {
  it('sends check-in and check-out reminders once and sets flags', async () => {
    const inRes = await Reservation.create({
      guest: guestUser._id, room: room._id, roomType: roomType._id,
      checkIn: hoursFromNow(5), checkOut: hoursFromNow(53),
      adults: 1, priceAtBooking: 200, source: 'website', status: 'confirmed',
    });
    const outRes = await Reservation.create({
      guest: guestUser._id, room: room._id, roomType: roomType._id,
      checkIn: hoursFromNow(-24), checkOut: hoursFromNow(5),
      adults: 1, priceAtBooking: 200, source: 'website', status: 'checked_in',
    });

    const first = await runBookingReminders(new Date());
    expect(first.checkInsSent).toBeGreaterThanOrEqual(1);
    expect(first.checkOutsSent).toBeGreaterThanOrEqual(1);
    expect((await Reservation.findById(inRes._id)).checkInReminderSent).toBe(true);
    expect((await Reservation.findById(outRes._id)).checkOutReminderSent).toBe(true);

    const second = await runBookingReminders(new Date());
    expect(second.checkInsSent).toBe(0);
    expect(second.checkOutsSent).toBe(0);
  });
});

describe('membership upgrade (Feature 6)', () => {
  it('upgrades silver -> gold with fake payment and bonus points', async () => {
    const res = await request(app)
      .post('/api/users/me/upgrade-membership')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ targetTier: 'gold', paymentMethod: 'card' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.membershipTier).toBe('gold');
    expect(res.body.data.user.rewardPoints).toBe(2100);
    expect(res.body.data.payment.amount).toBe(199);
    expect(res.body.data.payment.transactionId).toBeTruthy();
  });

  it('rejects invalid tiers and unauthenticated calls', async () => {
    const bad = await request(app)
      .post('/api/users/me/upgrade-membership')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ targetTier: 'silver' });
    expect(bad.status).toBe(400);

    const anon = await request(app).post('/api/users/me/upgrade-membership').send({ targetTier: 'gold' });
    expect(anon.status).toBe(401);
  });
});
