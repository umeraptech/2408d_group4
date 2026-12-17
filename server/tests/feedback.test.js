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
const Feedback = require('../src/models/Feedback');
const ServiceRequest = require('../src/models/ServiceRequest');
const Notification = require('../src/models/Notification');
const { signAccessToken } = require('../src/utils/jwt');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TYPE_NAME = `Feedback Type ${suffix}`;
const ROOM_NUMBER = `6${suffix.slice(-6)}`;
const ADMIN_EMAIL = `fb.admin${suffix}@luxurystay.com`;
const MANAGER_EMAIL = `fb.manager${suffix}@example.org`;
const RECEPTION_EMAIL = `fb.reception${suffix}@example.org`;
const HK_EMAIL = `fb.hk${suffix}@example.org`;
const GUEST_EMAIL = `fb.guest${suffix}@gmail.com`;
const GUEST2_EMAIL = `fb.guest2${suffix}@gmail.com`;

let adminToken, managerToken, receptionToken, guestToken, guest2Token;
let adminUser, managerUser, hkUser, guestUser, guest2User;
let roomType, room;
let completed1, completed2, completed3, pendingRes, otherCompleted;

function testUri() {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  return String(process.env.MONGO_URI).replace('/luxurystay?', '/luxurystay_test?');
}

function daysFromNow(days) {
  const d = new Date(Date.now() + days * 24 * 3600 * 1000);
  d.setHours(15, 0, 0, 0);
  return d;
}

async function makeReservation(guest, status, dayOffset) {
  return Reservation.create({
    guest: guest._id,
    room: room._id,
    roomType: roomType._id,
    checkIn: daysFromNow(dayOffset),
    checkOut: daysFromNow(dayOffset + 2),
    nights: 2,
    adults: 1,
    status,
    priceAtBooking: 200,
    totalAmount: 474,
    createdBy: guest._id,
  });
}

beforeAll(async () => {
  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 10000 });
  const emails = [ADMIN_EMAIL, MANAGER_EMAIL, RECEPTION_EMAIL, HK_EMAIL, GUEST_EMAIL, GUEST2_EMAIL];
  const oldUsers = await User.find({ email: { $in: emails } }).select('_id');
  await Feedback.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await ServiceRequest.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await Reservation.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await Notification.deleteMany({
    $or: [{ recipient: { $in: oldUsers.map((u) => u._id) } }, { recipientRole: { $in: ['manager', 'receptionist', 'admin'] } }],
  });
  await User.deleteMany({ email: { $in: emails } });
  await Room.deleteMany({ roomNumber: ROOM_NUMBER });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await Feedback.deleteMany({});

  adminUser = await User.create({ firstName: 'Fb', lastName: 'Admin', email: ADMIN_EMAIL, password: 'AdminPass!2025', role: 'admin', isEmailVerified: true });
  managerUser = await User.create({ firstName: 'Fb', lastName: 'Manager', email: MANAGER_EMAIL, password: 'Manager!2025', role: 'staff', staffRole: 'manager', isEmailVerified: true });
  const reception = await User.create({ firstName: 'Fb', lastName: 'Reception', email: RECEPTION_EMAIL, password: 'Reception!2025', role: 'staff', staffRole: 'receptionist', isEmailVerified: true });
  hkUser = await User.create({ firstName: 'Fb', lastName: 'House', email: HK_EMAIL, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true });
  guestUser = await User.create({ firstName: 'Fb', lastName: 'Guest', email: GUEST_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });
  guest2User = await User.create({ firstName: 'Fb', lastName: 'GuestTwo', email: GUEST2_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });

  adminToken = signAccessToken(adminUser);
  managerToken = signAccessToken(managerUser);
  receptionToken = signAccessToken(reception);
  guestToken = signAccessToken(guestUser);
  guest2Token = signAccessToken(guest2User);

  roomType = await RoomType.create({ name: TYPE_NAME, basePrice: 200, capacity: 2 });
  room = await Room.create({ roomNumber: ROOM_NUMBER, roomType: roomType._id, floor: 1 });

  completed1 = await makeReservation(guestUser, 'checked_out', -10);
  completed2 = await makeReservation(guestUser, 'checked_out', -20);
  completed3 = await makeReservation(guestUser, 'checked_out', -30);
  pendingRes = await makeReservation(guestUser, 'confirmed', 10);
  otherCompleted = await makeReservation(guest2User, 'checked_out', -5);
});

afterAll(async () => {
  const users = await User.find({ email: { $in: [ADMIN_EMAIL, MANAGER_EMAIL, RECEPTION_EMAIL, HK_EMAIL, GUEST_EMAIL, GUEST2_EMAIL] } }).select('_id');
  await Feedback.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await ServiceRequest.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await Reservation.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await Notification.deleteMany({
    $or: [{ recipient: { $in: users.map((u) => u._id) } }, { recipientRole: { $in: ['manager', 'receptionist', 'admin', 'housekeeping'] } }],
  });
  await Room.deleteMany({ roomNumber: ROOM_NUMBER });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await User.deleteMany({ email: { $in: users.map((u) => u._id) } });
  await mongoose.disconnect();
});

describe('feedback submission', () => {
  it('guest with completed stay submits feedback; sentiment positive derived', async () => {
    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        reservationId: completed1._id,
        ratings: { overall: 5, cleanliness: 5, staff: 4, food: 5, value: 4, location: 5 },
        comment: 'Wonderful stay!',
        wouldRecommend: true,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.feedback.sentiment).toBe('positive');

    const inDb = await Feedback.findById(res.body.data.feedback._id);
    expect(inDb.sentiment).toBe('positive');
  });

  it('duplicate feedback for same reservation → 409', async () => {
    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reservationId: completed1._id, ratings: { overall: 4 }, comment: 'again' });
    expect(res.status).toBe(409);
  });

  it('feedback for non-completed stay → 400; someone else\u2019s reservation → 403; staff → 403', async () => {
    const pending = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reservationId: pendingRes._id, ratings: { overall: 5 } });
    expect(pending.status).toBe(400);

    const foreign = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reservationId: otherCompleted._id, ratings: { overall: 5 } });
    expect(foreign.status).toBe(403);

    const asStaff = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ reservationId: completed2._id, ratings: { overall: 5 } });
    expect(asStaff.status).toBe(403);
  });

  it('low rating (1) derives negative sentiment and notifies managers', async () => {
    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        reservationId: completed2._id,
        ratings: { overall: 1, cleanliness: 1, staff: 2 },
        comment: 'Room was dirty.',
        wouldRecommend: false,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.feedback.sentiment).toBe('negative');

    const notes = await Notification.find({ recipientRole: 'manager', type: 'feedback' });
    expect(notes.length).toBeGreaterThanOrEqual(1);
  });

  it('neutral sentiment at overall 3', async () => {
    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reservationId: completed3._id, ratings: { overall: 3 }, comment: 'Average.' });
    expect(res.status).toBe(201);
    expect(res.body.data.feedback.sentiment).toBe('neutral');
  });
});

describe('feedback stats + public list + reply', () => {
  it('stats aggregate ratings with percentages', async () => {
    const res = await request(app).get('/api/feedback/stats').set('Authorization', `Bearer ${managerToken}`);
    expect(res.status).toBe(200);
    const stats = res.body.data;
    expect(stats.totalCount).toBe(3);
    expect(stats.avgOverall).toBe(3);
    expect(stats.byRating['5']).toBe(1);
    expect(stats.byRating['1']).toBe(1);
    expect(stats.byRating['3']).toBe(1);
    expect(stats.positivePct).toBe(33.3);
    expect(stats.negativePct).toBe(33.3);
    expect(stats.recentCount).toBe(3);
  });

  it('public list is accessible without auth', async () => {
    const res = await request(app).get('/api/feedback?limit=10');
    expect(res.status).toBe(200);
    expect(res.body.data.feedback.some((f) => f.comment === 'Wonderful stay!')).toBe(true);
  });

  it('manager reply is saved with repliedBy (receptionist blocked with 403)', async () => {
    const target = await Feedback.findOne({ reservation: completed2._id });
    const denied = await request(app)
      .patch(`/api/feedback/${target._id}/reply`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ text: 'Unauthorized' });
    expect(denied.status).toBe(403);

    const res = await request(app)
      .patch(`/api/feedback/${target._id}/reply`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ text: 'We sincerely apologize — the manager will contact you.' });
    expect(res.status).toBe(200);
    expect(res.body.data.feedback.staffReply.text).toMatch(/apologize/);
    expect(String(res.body.data.feedback.staffReply.repliedBy._id || res.body.data.feedback.staffReply.repliedBy)).toBeTruthy();
  });
});

describe('service requests', () => {
  let sr1;
  let sr2;

  it('guest creates request linked to reservation; room derived', async () => {
    const res = await request(app)
      .post('/api/service-requests')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ reservationId: pendingRes._id, serviceType: 'extra_pillows', details: 'Two extra pillows please' });
    expect(res.status).toBe(201);
    sr1 = res.body.data.serviceRequest;
    expect(sr1.status).toBe('requested');
    expect(String(sr1.room._id || sr1.room)).toBe(String(room._id));

    const notes = await Notification.find({ recipientRole: 'receptionist', type: 'system' });
    expect(notes.some((n) => n.title.includes('service request'))).toBe(true);
  });

  it('guest creates request by roomId without reservation', async () => {
    const res = await request(app)
      .post('/api/service-requests')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ roomId: room._id, serviceType: 'wake_up_call', requestedFor: daysFromNow(1).toISOString() });
    expect(res.status).toBe(201);
    sr2 = res.body.data.serviceRequest;
  });

  it('invalid serviceType → 400; missing room/reservation → 400', async () => {
    const bad = await request(app)
      .post('/api/service-requests')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ roomId: room._id, serviceType: 'helicopter' });
    expect(bad.status).toBe(400);

    const noRoom = await request(app)
      .post('/api/service-requests')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ serviceType: 'other' });
    expect(noRoom.status).toBe(400);
  });

  it('mine list is scoped to the guest', async () => {
    const mine = await request(app).get('/api/service-requests/mine').set('Authorization', `Bearer ${guestToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.serviceRequests.length).toBeGreaterThanOrEqual(2);

    const other = await request(app).get('/api/service-requests/mine').set('Authorization', `Bearer ${guest2Token}`);
    expect(other.body.data.serviceRequests.length).toBe(0);
  });

  it('staff updates status; completed stamps completedAt', async () => {
    const confirmed = await request(app)
      .patch(`/api/service-requests/${sr1._id}/status`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ status: 'in_progress' });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.serviceRequest.status).toBe('in_progress');

    const done = await request(app)
      .patch(`/api/service-requests/${sr1._id}/status`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ status: 'completed' });
    expect(done.body.data.serviceRequest.status).toBe('completed');
    expect(done.body.data.serviceRequest.completedAt).toBeTruthy();
  });

  it('assign: receptionist 403, manager 200 and bumps requested→confirmed', async () => {
    const denied = await request(app)
      .patch(`/api/service-requests/${sr2._id}/assign`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ assignedTo: hkUser._id });
    expect(denied.status).toBe(403);

    const ok = await request(app)
      .patch(`/api/service-requests/${sr2._id}/assign`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ assignedTo: hkUser._id });
    expect(ok.status).toBe(200);
    expect(String(ok.body.data.serviceRequest.assignedTo._id || ok.body.data.serviceRequest.assignedTo)).toBe(String(hkUser._id));
    expect(ok.body.data.serviceRequest.status).toBe('confirmed');
  });

  it('staff list filters by status', async () => {
    const res = await request(app)
      .get('/api/service-requests?status=completed')
      .set('Authorization', `Bearer ${receptionToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.serviceRequests.every((r) => r.status === 'completed')).toBe(true);
    expect(res.body.data.serviceRequests.some((r) => String(r._id) === String(sr1._id))).toBe(true);
  });
});
