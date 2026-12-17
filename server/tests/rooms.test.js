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
const { signAccessToken } = require('../src/utils/jwt');
const { emitRoomStatusChanged } = require('../src/services/socketService');
const { isCloudinaryConfigured } = require('../src/config/cloudinary');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const ROOM_NUMBER = `9${suffix.slice(-6)}`;
const ROOM_NUMBER_2 = `9${Number(suffix.slice(-6)) + 1}`;
const TYPE_NAME = `Deluxe King Test ${suffix}`;
const ADMIN_EMAIL = `rooms.admin${suffix}@luxurystay.com`;
const STAFF_EMAIL = `rooms.staff${suffix}@example.org`;
const MANAGER_EMAIL = `rooms.manager${suffix}@example.org`;
const GUEST_EMAIL = `rooms.guest${suffix}@gmail.com`;

let adminToken;
let staffToken;
let managerToken;
let guestToken;
let roomType;
let room;
let reservationId;

function testUri() {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  return String(process.env.MONGO_URI).replace('/luxurystay?', '/luxurystay_test?');
}

const checkIn = new Date(Date.now() + 7 * 24 * 3600 * 1000);
const checkOut = new Date(Date.now() + 9 * 24 * 3600 * 1000);
const farIn = new Date(Date.now() + 30 * 24 * 3600 * 1000);
const farOut = new Date(Date.now() + 32 * 24 * 3600 * 1000);

beforeAll(async () => {
  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 10000 });
  const emails = [ADMIN_EMAIL, STAFF_EMAIL, MANAGER_EMAIL, GUEST_EMAIL];
  await User.deleteMany({ email: { $in: emails } });
  await Room.deleteMany({ roomNumber: { $in: [ROOM_NUMBER, ROOM_NUMBER_2] } });
  await RoomType.deleteMany({ name: TYPE_NAME });

  const admin = await User.create({
    firstName: 'Room', lastName: 'Admin', email: ADMIN_EMAIL,
    password: 'AdminPass!2025', role: 'admin', isEmailVerified: true,
  });
  const staff = await User.create({
    firstName: 'Room', lastName: 'Staff', email: STAFF_EMAIL,
    password: 'StaffPass!2025', role: 'staff', staffRole: 'receptionist', isEmailVerified: true,
  });
  const manager = await User.create({
    firstName: 'Room', lastName: 'Manager', email: MANAGER_EMAIL,
    password: 'Manager!2025', role: 'staff', staffRole: 'manager', isEmailVerified: true,
  });
  const guest = await User.create({
    firstName: 'Room', lastName: 'Guest', email: GUEST_EMAIL,
    password: 'GuestPass!2025', role: 'guest', isEmailVerified: true,
  });

  adminToken = signAccessToken(admin);
  staffToken = signAccessToken(staff);
  managerToken = signAccessToken(manager);
  guestToken = signAccessToken(guest);
});

afterAll(async () => {
  const rooms = await Room.find({ roomNumber: { $in: [ROOM_NUMBER, ROOM_NUMBER_2] } }).select('_id');
  await mongoose.connection.collection('reservations').deleteMany({
    room: { $in: rooms.map((r) => r._id) },
  });
  await Room.deleteMany({ roomNumber: { $in: [ROOM_NUMBER, ROOM_NUMBER_2] } });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await User.deleteMany({ email: { $in: [ADMIN_EMAIL, STAFF_EMAIL, MANAGER_EMAIL, GUEST_EMAIL] } });
  await mongoose.disconnect();
});

describe('room types + creation', () => {
  it('admin creates a room type; duplicate name → 409', async () => {
    const res = await request(app)
      .post('/api/rooms/types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: TYPE_NAME,
        category: 'Deluxe',
        description: 'Test deluxe room',
        basePrice: 250,
        capacity: 2,
        bedConfiguration: '1 King',
        size: 42,
        amenities: ['wifi', 'tv', 'ac'],
      });
    expect(res.status).toBe(201);
    roomType = res.body.data.roomType;

    const dup = await request(app)
      .post('/api/rooms/types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: TYPE_NAME, basePrice: 100 });
    expect(dup.status).toBe(409);
  });

  it('image upload without Cloudinary credentials → 503', async () => {
    // Fully decodable 1x1 PNG so configured Cloudinary accepts the upload.
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );
    const res = await request(app)
      .post('/api/rooms/types')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('name', `Photo Type ${suffix}`)
      .field('basePrice', '300')
      .attach('image', pngBytes, { filename: 'room.png', contentType: 'image/png' });
    if (isCloudinaryConfigured) {
      expect([201, 400]).toContain(res.status);
    } else {
      expect(res.status).toBe(503);
    }
    await RoomType.deleteMany({ name: `Photo Type ${suffix}` });
  });

  it('image upload with spoofed content (bad magic bytes) → 400', async () => {
    const res = await request(app)
      .post('/api/rooms/types')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('name', `Spoof Type ${suffix}`)
      .field('basePrice', '300')
      .attach('image', Buffer.from('not-an-image'), { filename: 'room.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    await RoomType.deleteMany({ name: `Spoof Type ${suffix}` });
  });

  it('non-admin cannot create room types or rooms', async () => {
    const asStaff = await request(app)
      .post('/api/rooms/types')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: `Staff Type ${suffix}`, basePrice: 100 });
    expect(asStaff.status).toBe(403);
  });

  it('admin creates a room; duplicate number → 409', async () => {
    const res = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ roomNumber: ROOM_NUMBER, roomType: roomType._id, floor: 3, notes: 'Sea view' });
    expect(res.status).toBe(201);
    room = res.body.data.room;
    expect(room.status).toBe('available');

    const dup = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ roomNumber: ROOM_NUMBER, roomType: roomType._id, floor: 3 });
    expect(dup.status).toBe(409);
  });
});

describe('public endpoints + availability', () => {
  it('GET / lists room types with today\u2019s availability count', async () => {
    const res = await request(app).get('/api/rooms');
    expect(res.status).toBe(200);
    const found = res.body.data.roomTypes.find((t) => t._id === roomType._id);
    expect(found).toBeTruthy();
    expect(found.availableCount).toBeGreaterThanOrEqual(1);
    expect(found.totalCount).toBeGreaterThanOrEqual(1);
  });

  it('GET /:id returns room details publicly', async () => {
    const res = await request(app).get(`/api/rooms/${room._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.room.roomNumber).toBe(ROOM_NUMBER);
    expect(res.body.data.room.roomType.name).toBe(TYPE_NAME);
  });

  it('room is available for free dates, then excluded by an overlapping reservation', async () => {
    const q = `checkIn=${checkIn.toISOString()}&checkOut=${checkOut.toISOString()}&guests=1&roomType=${roomType._id}`;
    const free = await request(app).get(`/api/rooms/availability?${q}`);
    expect(free.status).toBe(200);
    expect(free.body.data.available.some((r) => r.roomNumber === ROOM_NUMBER)).toBe(true);

    const inserted = await mongoose.connection.collection('reservations').insertOne({
      room: new mongoose.Types.ObjectId(room._id),
      checkIn,
      checkOut,
      status: 'confirmed',
      createdAt: new Date(),
    });
    reservationId = inserted.insertedId;

    const blocked = await request(app).get(`/api/rooms/availability?${q}`);
    expect(blocked.body.data.available.some((r) => r.roomNumber === ROOM_NUMBER)).toBe(false);

    const otherDates = await request(app)
      .get(`/api/rooms/availability?checkIn=${farIn.toISOString()}&checkOut=${farOut.toISOString()}&guests=1`);
    expect(otherDates.body.data.available.some((r) => r.roomNumber === ROOM_NUMBER)).toBe(true);
  });

  it('capacity filter excludes rooms that are too small', async () => {
    const res = await request(app)
      .get(`/api/rooms/availability?checkIn=${farIn.toISOString()}&checkOut=${farOut.toISOString()}&guests=9&roomType=${roomType._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.available.some((r) => r.roomNumber === ROOM_NUMBER)).toBe(false);
  });

  it('invalid date range → 400', async () => {
    const res = await request(app)
      .get(`/api/rooms/availability?checkIn=${checkOut.toISOString()}&checkOut=${checkIn.toISOString()}`);
    expect(res.status).toBe(400);
  });
});

describe('assign → release → auto-cleaning flow', () => {
  it('staff marks room occupied', async () => {
    const res = await request(app)
      .patch(`/api/rooms/${room._id}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'occupied' });
    expect(res.status).toBe(200);
    expect(res.body.data.room.status).toBe('occupied');
  });

  it('releasing occupied room (→ available) auto-transitions to cleaning', async () => {
    await mongoose.connection.collection('reservations').deleteOne({ _id: reservationId });

    const res = await request(app)
      .patch(`/api/rooms/${room._id}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'available' });
    expect(res.status).toBe(200);
    expect(res.body.data.room.status).toBe('cleaning');

    const inDb = await Room.findById(room._id);
    expect(inDb.status).toBe('cleaning');
  });

  it('cleaning → available succeeds and stamps lastCleanedAt', async () => {
    const res = await request(app)
      .patch(`/api/rooms/${room._id}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'available' });
    expect(res.status).toBe(200);
    expect(res.body.data.room.status).toBe('available');
    expect(res.body.data.room.lastCleanedAt).toBeTruthy();
  });

  it('guest cannot change room status (403); unauthenticated → 401', async () => {
    const asGuest = await request(app)
      .patch(`/api/rooms/${room._id}/status`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ status: 'maintenance' });
    expect(asGuest.status).toBe(403);

    const anon = await request(app)
      .patch(`/api/rooms/${room._id}/status`)
      .send({ status: 'maintenance' });
    expect(anon.status).toBe(401);
  });
});

describe('inventory, summary, admin updates, soft delete', () => {
  it('staff can view inventory with filters; guest cannot', async () => {
    const res = await request(app)
      .get(`/api/rooms/inventory?status=available&floor=3`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.rooms.some((r) => r.roomNumber === ROOM_NUMBER)).toBe(true);
    expect(res.body.data.summary.available).toBeGreaterThanOrEqual(1);

    const asGuest = await request(app)
      .get('/api/rooms/inventory')
      .set('Authorization', `Bearer ${guestToken}`);
    expect(asGuest.status).toBe(403);
  });

  it('GET /status-summary returns counts by status', async () => {
    const res = await request(app)
      .get('/api/rooms/status-summary')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.summary.total).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.data.summary.available).toBe('number');
  });

  it('manager can PATCH room; receptionist cannot', async () => {
    const ok = await request(app)
      .patch(`/api/rooms/${room._id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ floor: 4 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.room.floor).toBe(4);

    const denied = await request(app)
      .patch(`/api/rooms/${room._id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ floor: 5 });
    expect(denied.status).toBe(403);
  });

  it('admin soft-deletes room (isActive=false) and it leaves public/availability views', async () => {
    const res = await request(app)
      .delete(`/api/rooms/${room._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.room.isActive).toBe(false);

    const detail = await request(app).get(`/api/rooms/${room._id}`);
    expect(detail.status).toBe(404);
  });

  it('model hooks emit safely when Socket.IO is not initialized', async () => {
    expect(emitRoomStatusChanged({ roomId: 'x', roomNumber: '1', oldStatus: 'available', newStatus: 'occupied' })).toBe(false);
  });

  describe('room-type editing + image gallery (Group 2)', () => {
    const galleryTypeName = `Gallery Type ${suffix}`;
    const galleryRoomNumber = `8${suffix.slice(-6)}`;
    let galleryType;
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );

    afterAll(async () => {
      await RoomType.deleteMany({ name: galleryTypeName });
      await Room.deleteMany({ roomNumber: galleryRoomNumber });
    });

    it('PATCH /types/:id updates fields via multipart', async () => {
      galleryType = await RoomType.create({
        name: galleryTypeName,
        basePrice: 300,
        capacity: 2,
        images: [{ url: 'https://example.com/a.jpg', publicId: '', caption: 'first' }],
      });
      expect(galleryType.toJSON().primaryImage).toBe('https://example.com/a.jpg');

      const res = await request(app)
        .patch(`/api/rooms/types/${galleryType._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .field('basePrice', '555')
        .field('capacity', '3');
      expect(res.status).toBe(200);
      expect(res.body.data.roomType.basePrice).toBe(555);
      expect(res.body.data.roomType.capacity).toBe(3);
    });

    it('image gallery: add without file → 400; with file → uploaded (or clear failure when Cloudinary env is bad); remove works', async () => {
      const noFile = await request(app)
        .post(`/api/rooms/types/${galleryType._id}/images`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(noFile.status).toBe(400);

      const before = (await RoomType.findById(galleryType._id)).images.length;
      const withFile = await request(app)
        .post(`/api/rooms/types/${galleryType._id}/images`)
        .set('Authorization', `Bearer ${adminToken}`)
        .field('caption', 'gallery shot')
        .attach('image', png1x1, { filename: 'g.png', contentType: 'image/png' });

      if (isCloudinaryConfigured && withFile.status === 200) {
        const imageId = withFile.body.data.image._id;
        expect(imageId).toBeTruthy();
        expect((await RoomType.findById(galleryType._id)).images.length).toBe(before + 1);

        const removed = await request(app)
          .delete(`/api/rooms/types/${galleryType._id}/images/${imageId}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(removed.status).toBe(200);
        expect((await RoomType.findById(galleryType._id)).images.length).toBe(before);

        const missing = await request(app)
          .delete(`/api/rooms/types/${galleryType._id}/images/${imageId}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(missing.status).toBe(404);
      } else if (isCloudinaryConfigured) {
        // Real .env may hold an invalid cloud name — upload must fail clearly, not 500.
        expect(withFile.status).toBe(400);
        expect(withFile.body.message).toMatch(/upload failed/i);
      } else {
        expect(withFile.status).toBe(503);
      }

      // Remove route exercised independently via a model-pushed image (no Cloudinary call).
      const doc = await RoomType.findById(galleryType._id);
      doc.images.push({ url: 'https://example.com/to-remove.jpg', publicId: '', caption: 'remove me' });
      await doc.save();
      const pushed = doc.images[doc.images.length - 1];
      const removed = await request(app)
        .delete(`/api/rooms/types/${galleryType._id}/images/${pushed._id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(removed.status).toBe(200);
      expect((await RoomType.findById(galleryType._id)).images.length).toBe(before);
    });

    it('POST /rooms accepts a multipart image (201 + cloudinary url, or 503 unconfigured)', async () => {
      const res = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('roomNumber', galleryRoomNumber)
        .field('roomType', String(galleryType._id))
        .field('floor', '8')
        .field('caption', 'actual room')
        .attach('image', png1x1, { filename: 'room.png', contentType: 'image/png' });

      if (isCloudinaryConfigured && res.status === 201) {
        expect(res.body.data.room.image.url).toContain('cloudinary');
        expect(res.body.data.room.image.caption).toBe('actual room');
      } else if (isCloudinaryConfigured) {
        // Invalid Cloudinary env (e.g. bad cloud_name) must fail clearly with 400.
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/upload failed/i);
      } else {
        expect(res.status).toBe(503);
      }
    });

    it('non-admin cannot update room types or add gallery images', async () => {
      const denied = await request(app)
        .patch(`/api/rooms/types/${galleryType._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ basePrice: 1 });
      expect(denied.status).toBe(403);
    });
  });
});
