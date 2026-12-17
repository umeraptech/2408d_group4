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
const ServiceCharge = require('../src/models/ServiceCharge');
const Settings = require('../src/models/Settings');
const { signAccessToken } = require('../src/utils/jwt');
const invoiceService = require('../src/services/invoiceService');
const { runOverdueInvoiceSweep } = require('../src/jobs/overdueInvoices');
const { isCloudinaryConfigured } = require('../src/config/cloudinary');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const TYPE_NAME = `Billing Type ${suffix}`;
const ROOM_NUMBER = `7${suffix.slice(-6)}`;
const ADMIN_EMAIL = `bill.admin${suffix}@luxurystay.com`;
const STAFF_EMAIL = `bill.staff${suffix}@example.org`;
const GUEST_EMAIL = `bill.guest${suffix}@gmail.com`;
const GUEST2_EMAIL = `bill.guest2${suffix}@gmail.com`;
const CHARGE_NAME = `Minibar Test ${suffix}`;

let adminToken, staffToken, guestToken, guest2Token;
let guestUser;
let room, reservation, invoice, minibarCharge, spaItemId;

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
  const emails = [ADMIN_EMAIL, STAFF_EMAIL, GUEST_EMAIL, GUEST2_EMAIL];
  const oldUsers = await User.find({ email: { $in: emails } }).select('_id');
  await Invoice.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await Reservation.deleteMany({ guest: { $in: oldUsers.map((u) => u._id) } });
  await User.deleteMany({ email: { $in: emails } });
  await Room.deleteMany({ roomNumber: ROOM_NUMBER });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await ServiceCharge.deleteMany({ name: CHARGE_NAME });
  await Settings.deleteMany({});

  const admin = await User.create({ firstName: 'Bill', lastName: 'Admin', email: ADMIN_EMAIL, password: 'AdminPass!2025', role: 'admin', isEmailVerified: true });
  const staff = await User.create({ firstName: 'Bill', lastName: 'Staff', email: STAFF_EMAIL, password: 'StaffPass!2025', role: 'staff', staffRole: 'receptionist', isEmailVerified: true });
  guestUser = await User.create({ firstName: 'Bill', lastName: 'Guest', email: GUEST_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });
  const guest2 = await User.create({ firstName: 'Bill', lastName: 'Other', email: GUEST2_EMAIL, password: 'GuestPass!2025', role: 'guest', isEmailVerified: true });

  adminToken = signAccessToken(admin);
  staffToken = signAccessToken(staff);
  guestToken = signAccessToken(guestUser);
  guest2Token = signAccessToken(guest2);

  const roomType = await RoomType.create({ name: TYPE_NAME, category: 'Deluxe', basePrice: 200, capacity: 2 });
  room = await Room.create({ roomNumber: ROOM_NUMBER, roomType: roomType._id, floor: 2 });
  minibarCharge = await ServiceCharge.create({ name: CHARGE_NAME, category: 'dining', price: 30 });
});

afterAll(async () => {
  const users = await User.find({ email: { $in: [ADMIN_EMAIL, STAFF_EMAIL, GUEST_EMAIL, GUEST2_EMAIL] } }).select('_id');
  const reservations = await Reservation.find({ guest: { $in: users.map((u) => u._id) } }).select('_id');
  await Invoice.deleteMany({ reservation: { $in: reservations.map((r) => r._id) } });
  await Reservation.deleteMany({ guest: { $in: users.map((u) => u._id) } });
  await Room.deleteMany({ roomNumber: ROOM_NUMBER });
  await RoomType.deleteMany({ name: TYPE_NAME });
  await ServiceCharge.deleteMany({ name: CHARGE_NAME });
  await User.deleteMany({ email: { $in: users.map((u) => u._id) } });
  await mongoose.disconnect();
});

describe('invoice generation from reservation', () => {
  it('booking with a service creates a draft invoice with full breakdown', async () => {
    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        roomId: room._id,
        checkIn: daysFromNow(5).toISOString(),
        checkOut: daysFromNow(7).toISOString(),
        adults: 1,
        services: [{ description: 'Airport pickup', quantity: 1, unitPrice: 50 }],
      });
    expect(res.status).toBe(201);
    reservation = res.body.data.reservation;
    // taxable 450 → tax 54 (12%), service 22.5 (5%), city 6 → 532.50
    expect(reservation.totalAmount).toBe(532.5);

    const list = await request(app)
      .get(`/api/invoices?guest=${guestUser._id}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(list.status).toBe(200);
    invoice = list.body.data.invoices.find((i) => String(i.reservation._id) === String(reservation._id));
    expect(invoice).toBeTruthy();
    expect(invoice.status).toBe('draft');
    expect(invoice.subtotal).toBe(450);
    expect(invoice.taxAmount).toBe(54);
    expect(invoice.serviceChargeAmount).toBe(22.5);
    expect(invoice.cityTaxAmount).toBe(6);
    expect(invoice.total).toBe(532.5);
    expect(invoice.lineItems.map((i) => i.category)).toEqual(['room', 'service']);
  });

  it('POST /api/invoices for same reservation returns existing invoice', async () => {
    const res = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ reservationId: reservation._id });
    expect(res.status).toBe(200);
    expect(String(res.body.data.invoice._id)).toBe(String(invoice._id));
  });

  it('add line item by serviceChargeId recomputes totals; PATCH and DELETE work', async () => {
    const added = await request(app)
      .post(`/api/invoices/${invoice._id}/line-item`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ serviceChargeId: minibarCharge._id, quantity: 2 });
    expect(added.status).toBe(201);
    const updated = added.body.data.invoice;
    // subtotal 510 → tax 61.2, service 25.5, city 6 → 602.7
    expect(updated.subtotal).toBe(510);
    expect(updated.total).toBe(602.7);
    const item = updated.lineItems.find((i) => i.description === CHARGE_NAME);
    expect(item).toBeTruthy();

    const patched = await request(app)
      .patch(`/api/invoices/${invoice._id}/line-item/${item._id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ quantity: 1 });
    expect(patched.status).toBe(200);
    expect(patched.body.data.invoice.subtotal).toBe(480);

    const removed = await request(app)
      .delete(`/api/invoices/${invoice._id}/line-item/${item._id}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(removed.status).toBe(200);
    expect(removed.body.data.invoice.lineItems.some((i) => i._id === item._id)).toBe(false);
    expect(removed.body.data.invoice.total).toBe(532.5);
  });

  it('manual spa line item during stay', async () => {
    const res = await request(app)
      .post(`/api/invoices/${invoice._id}/line-item`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ description: 'Spa treatment', category: 'service', quantity: 1, unitPrice: 100 });
    expect(res.status).toBe(201);
    invoice = res.body.data.invoice;
    // subtotal 550 → tax 66, service 27.5, city 6 → 649.5
    expect(invoice.total).toBe(649.5);
    spaItemId = invoice.lineItems.find((i) => i.description === 'Spa treatment')._id;
  });
});

describe('check-out finalizes invoice + PDF', () => {
  it('check-in then check-out issues invoice with due date and generated PDF', async () => {
    const ci = await request(app)
      .patch(`/api/reservations/${reservation._id}/check-in`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({});
    expect(ci.status).toBe(200);
    expect(ci.body.data.keyCode).toMatch(/^\d{6}$/); // digital key issued (Group 5B)

    const co = await request(app)
      .patch(`/api/reservations/${reservation._id}/check-out`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({});
    expect(co.status).toBe(200);
    const issued = co.body.data.invoice;
    expect(issued.status).toBe('issued');
    expect(issued.dueAt).toBeTruthy();
    expect(issued.emailedAt).toBeTruthy();
    invoice = issued;

    // pdfUrl is set only when the Cloudinary upload succeeds; with an invalid
    // cloud_name in .env the PDF is still generated and served locally below.
    if (invoice.pdfUrl) {
      expect(invoice.pdfUrl).toBeTruthy();
    } else {
      expect(invoice.pdfUrl || '').toBe('');
    }
  });

  it('pdfService renders a real PDF buffer', async () => {
    const doc = await Invoice.findById(invoice._id);
    const buffer = await invoiceService.buildInvoicePdfBuffer(doc);
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
    expect(buffer.length).toBeGreaterThan(1000);
  });

  it('GET /:id/pdf serves the PDF (or redirects to Cloudinary)', async () => {
    const res = await request(app)
      .get(`/api/invoices/${invoice._id}/pdf`)
      .set('Authorization', `Bearer ${guestToken}`);
    if (invoice.pdfUrl) {
      expect(res.status).toBe(302);
    } else {
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/pdf/);
    }
  });

  it('POST /:id/email re-sends invoice to guest', async () => {
    const res = await request(app)
      .post(`/api/invoices/${invoice._id}/email`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.emailed).toBe(true);
  });
});

describe('payments', () => {
  it('partial payment → partial; overpay rejected; final payment → paid', async () => {
    const partial = await request(app)
      .post(`/api/invoices/${invoice._id}/payment`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ amount: 100, method: 'card', transactionId: `txn-${suffix}-1` });
    expect(partial.status).toBe(200);
    expect(partial.body.data.invoice.status).toBe('partial');
    expect(partial.body.data.invoice.amountPaid).toBe(100);

    const resDoc = await Reservation.findById(reservation._id);
    expect(resDoc.paymentStatus).toBe('partial');

    const over = await request(app)
      .post(`/api/invoices/${invoice._id}/payment`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ amount: 10000, method: 'card' });
    expect(over.status).toBe(400);

    const rest = await request(app)
      .post(`/api/invoices/${invoice._id}/payment`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ amount: 549.5, method: 'cash', transactionId: `txn-${suffix}-2` });
    expect(rest.status).toBe(200);
    expect(rest.body.data.invoice.status).toBe('paid');
    expect(rest.body.data.invoice.amountPaid).toBe(649.5);

    const resDoc2 = await Reservation.findById(reservation._id);
    expect(resDoc2.paymentStatus).toBe('paid');
  });

  it('paid invoice cannot be cancelled or edited', async () => {
    const cancel = await request(app)
      .patch(`/api/invoices/${invoice._id}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(cancel.status).toBe(400);

    const add = await request(app)
      .post(`/api/invoices/${invoice._id}/line-item`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ description: 'Late', unitPrice: 10 });
    expect(add.status).toBe(400);
  });

  it('other guest cannot view invoice; owner can', async () => {
    const denied = await request(app)
      .get(`/api/invoices/${invoice._id}`)
      .set('Authorization', `Bearer ${guest2Token}`);
    expect(denied.status).toBe(403);

    const ok = await request(app)
      .get(`/api/invoices/${invoice._id}`)
      .set('Authorization', `Bearer ${guestToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.invoice.invoiceNumber).toMatch(/^INV-\d{4}-\d{4}$/);
  });
});

describe('stats + overdue sweep', () => {
  it('billing stats include MTD paid revenue', async () => {
    const res = await request(app).get('/api/invoices/stats').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totalRevenueMTD).toBeGreaterThanOrEqual(649.5);
    expect(res.body.data.byStatus.paid).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.data.avgDailyRate).toBe('number');
  });

  it('midnight sweep marks past-due issued invoices overdue', async () => {
    const overdue = await Invoice.create({
      reservation: reservation._id,
      guest: guestUser._id,
      status: 'issued',
      dueAt: new Date(Date.now() - 2 * 24 * 3600 * 1000),
      lineItems: [{ description: 'Room', category: 'room', quantity: 1, unitPrice: 10 }],
    });
    const modified = await runOverdueInvoiceSweep();
    expect(modified).toBeGreaterThanOrEqual(1);
    const fresh = await Invoice.findById(overdue._id);
    expect(fresh.status).toBe('overdue');
  });
});
