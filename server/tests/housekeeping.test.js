jest.setTimeout(90000);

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
const HousekeepingTask = require('../src/models/HousekeepingTask');
const MaintenanceRequest = require('../src/models/MaintenanceRequest');
const Notification = require('../src/models/Notification');
const { signAccessToken } = require('../src/utils/jwt');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TYPE_NAME = `HK Type ${suffix}`;
const emails = {
  admin: `hk.admin${suffix}@luxurystay.com`,
  manager: `hk.manager${suffix}@example.org`,
  hk1: `hk.one${suffix}@example.org`,
  hk2: `hk.two${suffix}@example.org`,
  maint: `hk.maint${suffix}@example.org`,
  guest: `hk.guest${suffix}@gmail.com`,
};

let adminToken, managerToken, hk1Token, hk2Token, maintToken, guestToken;
let adminUser, hk1User, maintUser, guestUser;
let roomType, roomA, roomB;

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
  const old = await User.find({ email: { $in: Object.values(emails) } }).select('_id');
  const oldIds = old.map((u) => u._id);
  await Invoice.deleteMany({ guest: { $in: oldIds } });
  await Reservation.deleteMany({ guest: { $in: oldIds } });
  await User.deleteMany({ email: { $in: Object.values(emails) } });
  await Room.deleteMany({ roomNumber: { $regex: `^HK${suffix.slice(-6)}` } });
  await RoomType.deleteMany({ name: TYPE_NAME });

  adminUser = await User.create({ firstName: 'HK', lastName: 'Admin', email: emails.admin, password: 'AdminPass!2025', role: 'admin', isEmailVerified: true });
  const manager = await User.create({ firstName: 'HK', lastName: 'Manager', email: emails.manager, password: 'Manager!2025', role: 'staff', staffRole: 'manager', isEmailVerified: true });
  hk1User = await User.create({ firstName: 'Hana', lastName: 'Cleaner', email: emails.hk1, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true });
  const hk2 = await User.create({ firstName: 'Henry', lastName: 'Cleaner', email: emails.hk2, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true });
  maintUser = await User.create({ firstName: 'Mike', lastName: 'Fixer', email: emails.maint, password: 'MaintPass!2025', role: 'staff', staffRole: 'maintenance', isEmailVerified: true });
  guestUser = await User.create({ firstName: 'Gina', lastName: 'Guest', email: emails.guest, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });

  adminToken = signAccessToken(adminUser);
  managerToken = signAccessToken(manager);
  hk1Token = signAccessToken(hk1User);
  hk2Token = signAccessToken(hk2);
  maintToken = signAccessToken(maintUser);
  guestToken = signAccessToken(guestUser);

  roomType = await RoomType.create({ name: TYPE_NAME, category: 'Deluxe', basePrice: 100, capacity: 2 });
  roomA = await Room.create({ roomNumber: `HK${suffix.slice(-6)}A`, roomType: roomType._id, floor: 2, status: 'occupied' });
  roomB = await Room.create({ roomNumber: `HK${suffix.slice(-6)}B`, roomType: roomType._id, floor: 2, status: 'occupied' });
});

afterAll(async () => {
  const users = await User.find({ email: { $in: Object.values(emails) } }).select('_id');
  const ids = users.map((u) => u._id);
  await Invoice.deleteMany({ guest: { $in: ids } });
  await Reservation.deleteMany({ guest: { $in: ids } });
  await MaintenanceRequest.deleteMany({ reportedBy: { $in: ids } });
  await HousekeepingTask.deleteMany({ createdBy: { $in: ids } });
  await Notification.deleteMany({ $or: [{ recipient: { $in: ids } }, { recipientRole: 'housekeeping' }] });
  await Room.deleteMany({ roomNumber: { $regex: `^HK${suffix.slice(-6)}` } });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await User.deleteMany({ email: { $in: Object.values(emails) } });
  await mongoose.disconnect();
});

async function createCheckedInReservation(room, bookingLabel) {
  const reservation = await Reservation.create({
    guest: guestUser._id,
    room: room._id,
    roomType: roomType._id,
    checkIn: daysFromNow(-1),
    checkOut: daysFromNow(0, 11),
    status: 'checked_in',
    priceAtBooking: 100,
    totalAmount: 120,
    checkedInAt: daysFromNow(-1),
    createdBy: adminUser._id,
  });
  room.currentReservation = reservation._id;
  room.status = 'occupied';
  await room.save();
  return reservation;
}

describe('checkout auto-creates housekeeping task', () => {
  it('creates a pending checkout_clean task (medium) on check-out', async () => {
    const reservation = await createCheckedInReservation(roomA, 'A');

    const res = await request(app)
      .patch(`/api/reservations/${reservation._id}/check-out`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.housekeepingTask).toBeTruthy();
    expect(res.body.data.housekeepingTask.taskType).toBe('checkout_clean');
    expect(res.body.data.housekeepingTask.priority).toBe('medium');
    expect(res.body.data.housekeepingTask.status).toBe('assigned');
    expect(res.body.data.housekeepingTask.assignedTo).toBeTruthy();

    const task = await HousekeepingTask.findById(res.body.data.housekeepingTask._id);
    expect(task).toBeTruthy();
    expect(String(task.room)).toBe(String(roomA._id));

    const roomAfter = await Room.findById(roomA._id);
    expect(roomAfter.status).toBe('cleaning');
  });

  it('marks the checkout task urgent when the next guest arrives today', async () => {
    const reservation = await createCheckedInReservation(roomB, 'B');
    await Reservation.create({
      guest: guestUser._id,
      room: roomB._id,
      roomType: roomType._id,
      checkIn: daysFromNow(0, 16),
      checkOut: daysFromNow(2, 11),
      status: 'confirmed',
      priceAtBooking: 100,
      totalAmount: 240,
      createdBy: adminUser._id,
    });

    const res = await request(app)
      .patch(`/api/reservations/${reservation._id}/check-out`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.housekeepingTask.priority).toBe('urgent');
  });
});

describe('housekeeping task lifecycle + maintenance from reported issues', () => {
  let taskId;

  it('manager creates and assigns a task to a housekeeper', async () => {
    const room = await Room.findOne({ roomNumber: `HK${suffix.slice(-6)}A` });
    const created = await request(app)
      .post('/api/housekeeping')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ taskType: 'service_clean', room: String(room._id), priority: 'high' });
    expect(created.status).toBe(201);
    taskId = created.body.data.task._id;
    expect(created.body.data.task.status).toBe('assigned');
    expect(created.body.data.task.assignedTo).toBeTruthy();

    const assigned = await request(app)
      .patch(`/api/housekeeping/${taskId}/assign`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ assignedTo: String(hk1User._id) });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.task.status).toBe('assigned');
    expect(String(assigned.body.data.task.assignedTo._id)).toBe(String(hk1User._id));
  });

  it('rejects assigning a non-housekeeper', async () => {
    const res = await request(app)
      .patch(`/api/housekeeping/${taskId}/assign`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ assignedTo: String(guestUser._id) });
    expect(res.status).toBe(400);
  });

  it('only the assigned housekeeper can start the task', async () => {
    const wrong = await request(app)
      .patch(`/api/housekeeping/${taskId}/start`)
      .set('Authorization', `Bearer ${hk2Token}`)
      .send({});
    expect(wrong.status).toBe(403);

    const started = await request(app)
      .patch(`/api/housekeeping/${taskId}/start`)
      .set('Authorization', `Bearer ${hk1Token}`)
      .send({});
    expect(started.status).toBe(200);
    expect(started.body.data.task.status).toBe('in_progress');
    expect(started.body.data.task.startedAt).toBeTruthy();
  });

  it('completing with reportedIssues auto-creates maintenance requests', async () => {
    const before = await MaintenanceRequest.countDocuments({ reportedBy: hk1User._id });
    const res = await request(app)
      .patch(`/api/housekeeping/${taskId}/complete`)
      .set('Authorization', `Bearer ${hk1Token}`)
      .send({ notes: 'Done', reportedIssues: ['Leaking shower head', 'Torn curtain'] });
    expect(res.status).toBe(200);
    expect(res.body.data.task.status).toBe('completed');
    expect(res.body.data.task.completedAt).toBeTruthy();
    expect(typeof res.body.data.task.durationMinutes).toBe('number');
    expect(res.body.data.maintenanceRequests).toHaveLength(2);
    expect(res.body.data.maintenanceRequests[0].requestNumber).toMatch(/^MNT-\d{4}-\d{4}$/);

    const after = await MaintenanceRequest.countDocuments({ reportedBy: hk1User._id });
    expect(after).toBe(before + 2);
  });

  it('my-tasks returns only tasks assigned to the caller', async () => {
    const res = await request(app)
      .get('/api/housekeeping/my-tasks')
      .set('Authorization', `Bearer ${hk1Token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.tasks.some((t) => String(t._id) === String(taskId))).toBe(true);
    expect(res.body.data.tasks.every((t) => String(t.assignedTo._id) === String(hk1User._id))).toBe(true);
  });

  it('stats and team-workload endpoints respond (admin/manager)', async () => {
    const stats = await request(app).get('/api/housekeeping/stats').set('Authorization', `Bearer ${managerToken}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data).toMatchObject({ pending: expect.any(Number), inProgress: expect.any(Number), completed: expect.any(Number) });

    const workload = await request(app).get('/api/housekeeping/team-workload').set('Authorization', `Bearer ${adminToken}`);
    expect(workload.status).toBe(200);
    const mine = workload.body.data.workload.find((w) => String(w.assignedTo) === String(hk1User._id));
    expect(mine).toBeTruthy();
    expect(mine.completed).toBeGreaterThanOrEqual(1);
  });
});

describe('maintenance requests from guest portal + lifecycle', () => {
  let requestId;

  it('guest can report a maintenance issue', async () => {
    const room = await Room.findOne({ roomNumber: `HK${suffix.slice(-6)}B` });
    const res = await request(app)
      .post('/api/maintenance')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ room: String(room._id), issue: 'AC not cooling', category: 'hvac', priority: 'high', area: 'room' });
    expect(res.status).toBe(201);
    requestId = res.body.data.request._id;
    expect(res.body.data.request.status).toBe('open');
    expect(res.body.data.request.requestNumber).toMatch(/^MNT-\d{4}-\d{4}$/);
  });

  it('manager assigns to maintenance staff; tech starts and resolves', async () => {
    const assigned = await request(app)
      .patch(`/api/maintenance/${requestId}/assign`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ assignedTo: String(maintUser._id) });
    expect(assigned.status).toBe(200);

    const started = await request(app)
      .patch(`/api/maintenance/${requestId}/start`)
      .set('Authorization', `Bearer ${maintToken}`)
      .send({});
    expect(started.status).toBe(200);
    expect(started.body.data.request.status).toBe('in_progress');

    const resolved = await request(app)
      .patch(`/api/maintenance/${requestId}/resolve`)
      .set('Authorization', `Bearer ${maintToken}`)
      .send({ resolutionNotes: 'Replaced filter and topped up refrigerant' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.request.status).toBe('resolved');
    expect(resolved.body.data.request.resolvedAt).toBeTruthy();
    expect(typeof resolved.body.data.request.resolutionTimeMinutes).toBe('number');
  });

  it('maintenance stats (admin) aggregate correctly', async () => {
    const res = await request(app).get('/api/maintenance/stats').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.resolvedMTD).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.data.avgResolutionHours).toBe('number');
  });

  it('guests cannot list all maintenance requests', async () => {
    const res = await request(app).get('/api/maintenance').set('Authorization', `Bearer ${guestToken}`);
    expect(res.status).toBe(403);
  });

  it('guest can list only own reservations via /mine (portal)', async () => {
    const res = await request(app).get('/api/reservations/mine').set('Authorization', `Bearer ${guestToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.reservations.every((r) => String(r.guest._id) === String(guestUser._id))).toBe(true);
  });
});
