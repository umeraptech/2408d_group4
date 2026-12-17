jest.setTimeout(60000);

const path = require('path');
const fs = require('fs/promises');
const os = require('os');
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
const Setting = require('../src/models/Setting');
const Notification = require('../src/models/Notification');
const AuditLog = require('../src/models/AuditLog');
const { signAccessToken } = require('../src/utils/jwt');
const { pruneBackups } = require('../src/services/backupService');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TYPE_NAME = `Settings Type ${suffix}`;
const ROOM_NUMBER = `5${suffix.slice(-6)}`;
const ADMIN_EMAIL = `set.admin${suffix}@luxurystay.com`;
const RECEPTION_EMAIL = `set.reception${suffix}@example.org`;
const HK_EMAIL = `set.hk${suffix}@example.org`;
const GUEST_EMAIL = `set.guest${suffix}@gmail.com`;
const AUDIT_STAFF_EMAIL = `set.audit${suffix}@example.org`;

let adminToken, receptionToken, hkToken, guestToken;
let adminUser, guestUser;
let createdStaffId;

function testUri() {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  return String(process.env.MONGO_URI).replace('/luxurystay?', '/luxurystay_test?');
}

function daysFromNow(days) {
  const d = new Date(Date.now() + days * 24 * 3600 * 1000);
  d.setHours(15, 0, 0, 0);
  return d;
}

beforeAll(async () => {
  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 10000 });
  const emails = [ADMIN_EMAIL, RECEPTION_EMAIL, HK_EMAIL, GUEST_EMAIL, AUDIT_STAFF_EMAIL];
  const oldUsers = await User.find({ email: { $in: emails } }).select('_id');
  await Invoice.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await Reservation.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await Notification.deleteMany({});
  await AuditLog.deleteMany({});
  await User.deleteMany({ email: { $in: emails } });
  await Room.deleteMany({ roomNumber: ROOM_NUMBER });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await Setting.deleteMany({});

  adminUser = await User.create({ firstName: 'Set', lastName: 'Admin', email: ADMIN_EMAIL, password: 'AdminPass!2025', role: 'admin', isEmailVerified: true });
  const reception = await User.create({ firstName: 'Set', lastName: 'Reception', email: RECEPTION_EMAIL, password: 'Reception!2025', role: 'staff', staffRole: 'receptionist', isEmailVerified: true });
  const hk = await User.create({ firstName: 'Set', lastName: 'House', email: HK_EMAIL, password: 'HousePass!2025', role: 'staff', staffRole: 'housekeeping', isEmailVerified: true });
  guestUser = await User.create({ firstName: 'Set', lastName: 'Guest', email: GUEST_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });

  adminToken = signAccessToken(adminUser);
  receptionToken = signAccessToken(reception);
  hkToken = signAccessToken(hk);
  guestToken = signAccessToken(guestUser);
});

afterAll(async () => {
  const users = await User.find({ email: { $in: [ADMIN_EMAIL, RECEPTION_EMAIL, HK_EMAIL, GUEST_EMAIL, AUDIT_STAFF_EMAIL] } }).select('_id');
  const reservations = await Reservation.find({ guest: { $in: users.map((u) => u._id) } }).select('_id');
  await Invoice.deleteMany({ reservation: { $in: reservations.map((r) => r._id) } });
  await Reservation.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await Room.deleteMany({ roomNumber: ROOM_NUMBER });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await User.deleteMany({ email: { $in: users.map((u) => u._id) } });
  await mongoose.disconnect();
});

describe('settings CRUD + tax reflection in pricing', () => {
  it('GET /settings is admin-only and returns singleton defaults', async () => {
    const denied = await request(app).get('/api/settings').set('Authorization', `Bearer ${receptionToken}`);
    expect(denied.status).toBe(403);

    const res = await request(app).get('/api/settings').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.settings.property.name).toContain('LuxuryStay');
    expect(res.body.data.settings.taxes.roomTaxPct).toBe(12);
  });

  it('PATCH taxes.roomTaxPct=20 → next booking total uses 20%', async () => {
    const patch = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ taxes: { roomTaxPct: 20 } });
    expect(patch.status).toBe(200);
    expect(patch.body.data.settings.taxes.roomTaxPct).toBe(20);

    const roomType = await RoomType.create({ name: TYPE_NAME, basePrice: 200, capacity: 2 });
    const room = await Room.create({ roomNumber: ROOM_NUMBER, roomType: roomType._id, floor: 1 });

    const booked = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ roomId: room._id, checkIn: daysFromNow(3).toISOString(), checkOut: daysFromNow(5).toISOString(), adults: 1 });
    expect(booked.status).toBe(201);
    // subtotal 400, tax 20% = 80, service 5% = 20, city 3*2 = 6 → 506
    expect(booked.json?.data?.reservation?.totalAmount ?? booked.body.data.reservation.totalAmount).toBe(506);
    expect(booked.body.data.invoice.total).toBe(506);

    const restore = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ taxes: { roomTaxPct: 12 } });
    expect(restore.status).toBe(200);
  });

  it('PATCH integrations masks secrets in response but stores them', async () => {
    const res = await request(app)
      .patch('/api/settings/integrations/stripe')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ connected: true, apiKey: 'sk_test_secret123' });
    expect(res.status).toBe(200);
    expect(res.body.data.settings.integrations.stripe.connected).toBe(true);
    expect(res.body.data.settings.integrations.stripe.apiKey).toBe('********');

    const doc = await Setting.findOne().sort('-createdAt');
    expect(doc.integrations.stripe.apiKey).toBe('sk_test_secret123');

    const bad = await request(app)
      .patch('/api/settings/integrations/nope')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ connected: true });
    expect(bad.status).toBe(400);
  });
});

describe('notifications', () => {
  it('booking created notifications reach admin + receptionist, not housekeeping', async () => {
    const adminNotes = await request(app).get('/api/notifications').set('Authorization', `Bearer ${adminToken}`);
    expect(adminNotes.status).toBe(200);
    expect(adminNotes.body.data.notifications.some((n) => n.type === 'booking')).toBe(true);
    expect(adminNotes.body.data.unreadCount).toBeGreaterThanOrEqual(1);

    const receptionNotes = await request(app).get('/api/notifications').set('Authorization', `Bearer ${receptionToken}`);
    expect(receptionNotes.body.data.notifications.some((n) => n.type === 'booking')).toBe(true);

    const hkNotes = await request(app).get('/api/notifications').set('Authorization', `Bearer ${hkToken}`);
    expect(hkNotes.body.data.notifications.some((n) => n.type === 'booking')).toBe(false);
  });

  it('unread-count, mark one read, mark-all read', async () => {
    const before = await request(app).get('/api/notifications/unread-count').set('Authorization', `Bearer ${receptionToken}`);
    expect(before.body.data.unreadCount).toBeGreaterThanOrEqual(1);

    const list = await request(app).get('/api/notifications').set('Authorization', `Bearer ${receptionToken}`);
    const first = list.body.data.notifications.find((n) => !n.isRead);
    const read = await request(app)
      .patch(`/api/notifications/${first._id}/read`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({});
    expect(read.status).toBe(200);
    expect(read.body.data.notification.isRead).toBe(true);

    const all = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({});
    expect(all.status).toBe(200);

    const after = await request(app).get('/api/notifications/unread-count').set('Authorization', `Bearer ${receptionToken}`);
    expect(after.body.data.unreadCount).toBe(0);
  });
});

describe('audit log', () => {
  it('logs mutations with actor + redacted secrets; admin can query', async () => {
    const created = await request(app)
      .post('/api/users/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Audit',
        lastName: 'Staff',
        email: AUDIT_STAFF_EMAIL,
        staffRole: 'housekeeping',
        password: 'AuditPass!2025',
      });
    expect(created.status).toBe(201);
    createdStaffId = created.body.data.user._id;

    await new Promise((r) => setTimeout(r, 800));

    const logs = await request(app)
      .get('/api/audit-logs?entity=settings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logs.status).toBe(200);
    expect(logs.body.data.auditLogs.some((l) => l.action.startsWith('PATCH'))).toBe(true);

    let staffCreation;
    for (let attempt = 0; attempt < 12 && !staffCreation; attempt += 1) {
      const userLogs = await request(app)
        .get('/api/audit-logs?entity=users')
        .set('Authorization', `Bearer ${adminToken}`);
      staffCreation = userLogs.body.data.auditLogs.find((l) => l.action.startsWith('POST'));
      if (!staffCreation) await new Promise((r) => setTimeout(r, 500));
    }
    expect(staffCreation).toBeTruthy();
    expect(staffCreation.after.body.password).toBe('[REDACTED]');
    expect(String(staffCreation.actor._id) === String(adminUser._id)).toBe(true);
  });
});

describe('backup pruning', () => {
  it('keeps only the newest 7 backups', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ls-backups-'));
    try {
      for (let i = 0; i < 9; i += 1) {
        await fs.writeFile(path.join(dir, `backup-2026-01-0${i + 1}.gz`), 'x');
      }
      const removed = await pruneBackups(dir, 7);
      expect(removed).toBe(2);
      const remaining = await fs.readdir(dir);
      expect(remaining.length).toBe(7);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
