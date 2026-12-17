jest.setTimeout(60000);

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const crypto = require('crypto');
const request = require('supertest');

const app = require('../src/app');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');
const { googleVerify, isGoogleConfigured } = require('../src/config/passport');

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const GUEST_EMAIL = `test.guest${suffix}@gmail.com`;
const ADMIN_EMAIL = `test.admin${suffix}@luxurystay.com`;
const STAFF_EMAIL = `test.staff${suffix}@example.org`;
const STAFF_GMAIL = `test.staffg${suffix}@gmail.com`;
const GOOGLE_EMAIL = `test.google${suffix}@gmail.com`;
const RESEND_EMAIL = `test.resend${suffix}@gmail.com`;

const GUEST_PASSWORD = 'GuestPass!2025';
const ADMIN_PASSWORD = 'AdminPass!2025';
const STAFF_TEMP_PASSWORD = 'StaffTemp!2025';

let adminUser;
let adminToken;
let guestToken;
let refreshCookie;

function testUri() {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  return String(process.env.MONGO_URI).replace('/luxurystay?', '/luxurystay_test?');
}

async function login(email, password) {
  return request(app).post('/api/auth/login').send({ email, password });
}

function callGoogleVerify(profile) {
  return new Promise((resolve) => {
    googleVerify('access', 'refresh', profile, (err, user) => resolve({ err, user }));
  });
}

beforeAll(async () => {
  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 10000 });
  const emails = [GUEST_EMAIL, ADMIN_EMAIL, STAFF_EMAIL, STAFF_GMAIL, GOOGLE_EMAIL, RESEND_EMAIL];
  const old = await User.find({ email: { $in: emails } }).select('_id');
  await RefreshToken.deleteMany({ user: { $in: old.map((u) => u._id) } });
  await User.deleteMany({ email: { $in: emails } });

  adminUser = await User.create({
    firstName: 'Test',
    lastName: 'Admin',
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    role: 'admin',
    isEmailVerified: true,
    status: 'active',
  });
  const { signAccessToken } = require('../src/utils/jwt');
  adminToken = signAccessToken(adminUser);
});

afterAll(async () => {
  const emails = [GUEST_EMAIL, ADMIN_EMAIL, STAFF_EMAIL, STAFF_GMAIL, GOOGLE_EMAIL, RESEND_EMAIL];
  const users = await User.find({ email: { $in: emails } }).select('_id');
  await RefreshToken.deleteMany({ user: { $in: users.map((u) => u._id) } });
  await User.deleteMany({ email: { $in: emails } });
  await mongoose.disconnect();
});

describe('register → verify-email → login → /me flow', () => {
  it('registers a guest unverified and blocks login before verification', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        firstName: 'Test',
        lastName: 'Guest',
        email: GUEST_EMAIL,
        password: GUEST_PASSWORD,
        dataProcessingConsent: true,
        marketingConsent: true,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('guest');
    expect(res.body.data.user.isEmailVerified).toBe(false);
    expect(res.body.data.user.password).toBeUndefined();
    // GDPR consent recorded at registration (Group 5C)
    expect(res.body.data.user.consent.dataProcessing).toBe(true);
    expect(res.body.data.user.consent.marketing).toBe(true);
    expect(res.body.data.user.consent.consentGivenAt).toBeTruthy();

    const blocked = await login(GUEST_EMAIL, GUEST_PASSWORD);
    expect(blocked.status).toBe(403);
    expect(blocked.body.message).toMatch(/verify your email/i);
  });

  it('rejects weak passwords', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        firstName: 'Weak',
        lastName: 'Pass',
        email: `weak${suffix}@gmail.com`,
        password: 'weakpass',
        dataProcessingConsent: true,
      });
    expect(res.status).toBe(400);
  });

  it('verifies email with the 6-digit code and logs in', async () => {
    const user = await User.findOne({ email: GUEST_EMAIL });
    const code = user.generateEmailVerifyCode();
    await user.save();

    const bad = await request(app)
      .post('/api/auth/verify-email')
      .send({ email: GUEST_EMAIL, code: '000000' });
    expect(bad.status).toBe(400);

    const res = await request(app)
      .post('/api/auth/verify-email')
      .send({ email: GUEST_EMAIL, code });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.isEmailVerified).toBe(true);

    const session = await login(GUEST_EMAIL, GUEST_PASSWORD);
    expect(session.status).toBe(200);
    expect(session.body.data.accessToken).toBeTruthy();
    guestToken = session.body.data.accessToken;
    const cookies = session.headers['set-cookie'] || [];
    refreshCookie = cookies.find((c) => c.startsWith('refreshToken=')).split(';')[0];
    expect(cookies.join(' ')).toMatch(/accessToken=/);
  });

  it('returns current profile from /me with Bearer token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${guestToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(GUEST_EMAIL);
  });

  it('rejects /me without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rotates the refresh token', async () => {
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', refreshCookie);
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    guestToken = res.body.data.accessToken;
    refreshCookie = (res.headers['set-cookie'] || [])
      .find((c) => c.startsWith('refreshToken='))
      .split(';')[0];
  });

  it('cannot verify twice and rate-limits resend to 1/min', async () => {
    const again = await request(app)
      .post('/api/auth/resend-verify')
      .send({ email: GUEST_EMAIL });
    expect(again.status).toBe(400);

    await request(app)
      .post('/api/auth/register')
      .send({ firstName: 'Re', lastName: 'Send', email: RESEND_EMAIL, password: GUEST_PASSWORD, dataProcessingConsent: true });
    const first = await request(app).post('/api/auth/resend-verify').send({ email: RESEND_EMAIL });
    expect(first.status).toBe(200);
    const second = await request(app).post('/api/auth/resend-verify').send({ email: RESEND_EMAIL });
    expect(second.status).toBe(429);
  });
});

describe('Google OAuth (mocked verify callback)', () => {
  it('creates an auto-verified guest for a Gmail profile', async () => {
    const profile = {
      id: `google-${suffix}`,
      displayName: 'Gina Google',
      name: { givenName: 'Gina', familyName: 'Google' },
      emails: [{ value: GOOGLE_EMAIL }],
      photos: [{ value: 'https://example.com/avatar.jpg' }],
    };
    const { err, user } = await callGoogleVerify(profile);
    expect(err).toBeFalsy();
    expect(user.role).toBe('guest');
    expect(user.isEmailVerified).toBe(true);
    expect(user.googleId).toBe(`google-${suffix}`);

    const second = await callGoogleVerify(profile);
    expect(String(second.user._id)).toBe(String(user._id));
  });

  it('refuses non-Gmail Google accounts with 400', async () => {
    const { err, user } = await callGoogleVerify({
      id: `google-bad-${suffix}`,
      name: { givenName: 'Out', familyName: 'Looker' },
      emails: [{ value: `outsider${suffix}@outlook.com` }],
      photos: [],
    });
    expect(user).toBeFalsy();
    expect(err.statusCode).toBe(400);
    expect(err.message).toMatch(/Gmail/);
  });

  it('refuses Google login for staff accounts', async () => {
    await User.create({
      firstName: 'Staff',
      lastName: 'Gmail',
      email: STAFF_GMAIL,
      password: STAFF_TEMP_PASSWORD,
      role: 'staff',
      staffRole: 'receptionist',
      isEmailVerified: true,
    });
    const { err, user } = await callGoogleVerify({
      id: `google-staff-${suffix}`,
      name: { givenName: 'Staff', familyName: 'Gmail' },
      emails: [{ value: STAFF_GMAIL }],
      photos: [],
    });
    expect(user).toBeFalsy();
    expect(err.statusCode).toBe(403);
  });

  it('GET /google returns 503 when OAuth is not configured', async () => {
    const res = await request(app).get('/api/auth/google');
    if (isGoogleConfigured) {
      expect([302, 301]).toContain(res.status);
    } else {
      expect(res.status).toBe(503);
    }
  });
});

describe('staff management + role-based access', () => {
  let staffUser;
  let staffToken;

  it('admin creates staff account (any email domain)', async () => {
    const res = await request(app)
      .post('/api/users/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Sam',
        lastName: 'Staff',
        email: STAFF_EMAIL,
        phone: '+1 555 0100',
        staffRole: 'receptionist',
        password: STAFF_TEMP_PASSWORD,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('staff');
    expect(res.body.data.user.staffRole).toBe('receptionist');
    expect(res.body.data.user.createdBy).toBe(String(adminUser._id));
    staffUser = res.body.data.user;
  });

  it('staff can log in with email + password and change it', async () => {
    const session = await login(STAFF_EMAIL, STAFF_TEMP_PASSWORD);
    expect(session.status).toBe(200);
    staffToken = session.body.data.accessToken;

    const wrong = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ currentPassword: 'Nope!2025x', newPassword: 'Changed!2026' });
    expect(wrong.status).toBe(401);

    const changed = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ currentPassword: STAFF_TEMP_PASSWORD, newPassword: 'Changed!2026' });
    expect(changed.status).toBe(200);

    const relogin = await login(STAFF_EMAIL, 'Changed!2026');
    expect(relogin.status).toBe(200);
    staffToken = relogin.body.data.accessToken;

    const fresh = await User.findById(staffUser._id);
    expect(fresh.passwordChangedAt).toBeTruthy();
  });

  it('staff and guests cannot list users (403), admin can with filters', async () => {
    const asGuest = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${guestToken}`);
    expect(asGuest.status).toBe(403);

    const asStaff = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(asStaff.status).toBe(403);

    const asAdmin = await request(app)
      .get('/api/users?role=staff&staffRole=receptionist')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.users.some((u) => u.email === STAFF_EMAIL)).toBe(true);
  });

  it('staff can toggle own duty; guest cannot', async () => {
    const duty = await request(app)
      .patch(`/api/users/${staffUser._id}/duty`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ isOnDuty: true });
    expect(duty.status).toBe(200);
    expect(duty.body.data.user.isOnDuty).toBe(true);

    const guestDoc = await User.findOne({ email: GUEST_EMAIL });
    const guestDuty = await request(app)
      .patch(`/api/users/${guestDoc._id}/duty`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isOnDuty: true });
    expect(guestDuty.status).toBe(400);
  });

  it('self cannot escalate own role via PATCH', async () => {
    const guest = await User.findOne({ email: GUEST_EMAIL });
    const res = await request(app)
      .patch(`/api/users/${guest._id}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ role: 'admin', firstName: 'Updated' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('guest');
    expect(res.body.data.user.firstName).toBe('Updated');
  });

  it('cannot delete the admin account; soft-delete works on guests', async () => {
    const delAdmin = await request(app)
      .delete(`/api/users/${adminUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delAdmin.status).toBe(400);

    const guest = await User.findOne({ email: GUEST_EMAIL });
    const delGuest = await request(app)
      .delete(`/api/users/${guest._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delGuest.status).toBe(200);
    expect(delGuest.body.data.user.status).toBe('inactive');
  });
});

describe('password reset flow', () => {
  it('resets password with a valid token and logs in with the new one', async () => {
    const guest = await User.findOne({ email: GUEST_EMAIL });
    guest.status = 'active';
    const raw = crypto.randomBytes(32).toString('hex');
    guest.resetPasswordToken = crypto.createHash('sha256').update(raw).digest('hex');
    guest.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
    await guest.save();

    const bad = await request(app)
      .post('/api/auth/reset-password')
      .send({ email: GUEST_EMAIL, token: 'deadbeef'.repeat(8), newPassword: 'Reset!2026x' });
    expect(bad.status).toBe(400);

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ email: GUEST_EMAIL, token: raw, newPassword: 'Reset!2026x' });
    expect(res.status).toBe(200);

    const oldLogin = await login(GUEST_EMAIL, GUEST_PASSWORD);
    expect(oldLogin.status).toBe(401);

    const newLogin = await login(GUEST_EMAIL, 'Reset!2026x');
    expect(newLogin.status).toBe(200);
  });

  it('forgot-password responds generically for unknown emails', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: `nobody${suffix}@gmail.com` });
    expect(res.status).toBe(200);
  });
});

describe('logout', () => {
  it('clears cookies and revokes the refresh token', async () => {
    const session = await login(STAFF_EMAIL, 'Changed!2026');
    expect(session.status).toBe(200);
    const cookie = (session.headers['set-cookie'] || [])
      .find((c) => c.startsWith('refreshToken='))
      .split(';')[0];

    const out = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .set('Authorization', `Bearer ${session.body.data.accessToken}`);
    expect(out.status).toBe(200);

    const reuse = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookie);
    expect(reuse.status).toBe(401);
  });

  describe('avatar upload (Group 4)', () => {
    const { isCloudinaryConfigured } = require('../src/config/cloudinary');
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );

    it('PATCH /users/me/avatar without a file → 400', async () => {
      const res = await request(app)
        .patch('/api/users/me/avatar')
        .set('Authorization', `Bearer ${guestToken}`);
      expect(res.status).toBe(400);
    });

    it('PATCH /users/me/avatar with spoofed content → 400', async () => {
      const res = await request(app)
        .patch('/api/users/me/avatar')
        .set('Authorization', `Bearer ${guestToken}`)
        .attach('image', Buffer.from('not-an-image'), { filename: 'a.png', contentType: 'image/png' });
      expect(res.status).toBe(400);
    });

    it('PATCH /users/me/avatar uploads (201-style 200) or fails cleanly when Cloudinary env is bad/unconfigured', async () => {
      const res = await request(app)
        .patch('/api/users/me/avatar')
        .set('Authorization', `Bearer ${guestToken}`)
        .attach('image', png1x1, { filename: 'a.png', contentType: 'image/png' });
      if (!isCloudinaryConfigured) {
        expect(res.status).toBe(503);
      } else if (res.status === 200) {
        expect(res.body.data.user.avatar.url).toContain('cloudinary');
        expect(res.body.data.user.avatar.publicId).toBeTruthy();
      } else {
        // Invalid real-world env (bad cloud_name) surfaces as a clear 400.
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/upload failed/i);
      }
    });

    it('PATCH /users/:id/avatar is admin-only', async () => {
      const res = await request(app)
        .patch(`/api/users/${adminUser._id}/avatar`)
        .set('Authorization', `Bearer ${guestToken}`)
        .attach('image', png1x1, { filename: 'a.png', contentType: 'image/png' });
      expect(res.status).toBe(403);
    });

    it('PATCH /users/:id/avatar for a missing user → 404 (admin)', async () => {
      const res = await request(app)
        .patch('/api/users/64b64c000000000000000000/avatar')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('image', png1x1, { filename: 'a.png', contentType: 'image/png' });
      expect(res.status).toBe(404);
    });
  });

  describe('GDPR export + delete (Group 5C)', () => {
    const throwawayEmail = `gdpr.throw${suffix}@gmail.com`;
    let throwawayToken;
    let throwawayId;

    beforeAll(async () => {
      const u = await User.create({
        firstName: 'Throw',
        lastName: 'Away',
        email: throwawayEmail,
        password: 'Throwaway!2025',
        phone: '+1 555 010 9999',
        role: 'guest',
        isEmailVerified: true,
        status: 'active',
        consent: { marketing: false, dataProcessing: true, consentGivenAt: new Date(), consentVersion: '1.0' },
      });
      throwawayId = u._id;
      const session = await login(throwawayEmail, 'Throwaway!2025');
      expect(session.status).toBe(200);
      throwawayToken = session.body.data.accessToken;
    });

    afterAll(async () => {
      await User.deleteMany({ email: `deleted+${throwawayId}@anon.example` });
      await User.deleteMany({ email: throwawayEmail });
    });

    it('registration without data-processing consent → 400', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ firstName: 'No', lastName: 'Consent', email: `noconsent${suffix}@gmail.com`, password: GUEST_PASSWORD });
      expect(res.status).toBe(400);
    });

    it('GET /users/me/export returns GDPR PDF export', async () => {
      const res = await request(app)
        .get('/api/users/me/export')
        .set('Authorization', `Bearer ${throwawayToken}`)
        .buffer(true)
        .parse((resObj, callback) => {
          const chunks = [];
          resObj.on('data', (c) => chunks.push(c));
          resObj.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/pdf/);
      expect(Buffer.isBuffer(res.body)).toBe(true);
      expect(res.body.subarray(0, 4).toString()).toBe('%PDF');
    });

    it('admin cannot self-delete (403)', async () => {
      const res = await request(app)
        .delete('/api/users/me')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(403);
    });

    it('DELETE /users/me anonymizes PII, deactivates, and blocks login', async () => {
      const res = await request(app)
        .delete('/api/users/me')
        .set('Authorization', `Bearer ${throwawayToken}`);
      expect(res.status).toBe(200);

      const after = await User.findById(throwawayId);
      expect(after.firstName).toBe('Deleted');
      expect(after.lastName).toBe('User');
      expect(after.email).toBe(`deleted+${throwawayId}@anon.example`);
      expect(after.phone || '').toBeFalsy();
      expect(after.status).toBe('inactive');
      expect(after.consent.dataProcessing).toBe(false);

      const relogin = await login(after.email, 'Throwaway!2025');
      expect(relogin.status).not.toBe(200);

      const meAfter = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${throwawayToken}`);
      expect(meAfter.status).toBe(403); // inactive account re-checked per request
    });
  });
});
