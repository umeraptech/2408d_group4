const User = require('../models/User');
const ServiceCharge = require('../models/ServiceCharge');
const Settings = require('../models/Settings');
const { logger } = require('../config/logger');

async function seedAdminUser() {
  const email = (process.env.ADMIN_EMAIL || 'admin@luxurystay.com').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;

  const existingAdmin = await User.getAdmin();
  if (existingAdmin) {
    const withPassword = await User.findById(existingAdmin._id).select('+password');
    if (withPassword && !withPassword.password && password) {
      withPassword.password = password;
      withPassword.isEmailVerified = true;
      await withPassword.save();
      logger.info('Existing admin migrated to password login from env.');
    }
    return existingAdmin;
  }

  if (!password) {
    logger.warn('ADMIN_PASSWORD is not set; skipping admin seed.');
    return null;
  }

  const byEmail = await User.findOne({ email });
  if (byEmail) {
    byEmail.role = 'admin';
    byEmail.isEmailVerified = true;
    await byEmail.save();
    logger.info('Existing account promoted to system admin.');
    return byEmail;
  }

  const admin = await User.create({
    firstName: 'System',
    lastName: 'Administrator',
    email,
    password,
    role: 'admin',
    isEmailVerified: true,
    status: 'active',
  });

  logger.info(`Admin user seeded: ${admin.email}`);
  return admin;
}

async function seedDemoUsers() {
  const demos = [
    {
      firstName: 'Demo',
      lastName: 'Manager',
      email: 'demo.manager@luxurystay.com',
      password: 'Manager!2025',
      role: 'staff',
      staffRole: 'manager',
      isEmailVerified: true,
      status: 'active',
    },
    {
      firstName: 'Demo',
      lastName: 'Receptionist',
      email: 'demo.receptionist@luxurystay.com',
      password: 'Reception!2025',
      role: 'staff',
      staffRole: 'receptionist',
      isEmailVerified: true,
      status: 'active',
    },
    {
      firstName: 'Demo',
      lastName: 'Housekeeping',
      email: 'demo.housekeeping@luxurystay.com',
      password: 'Housekeep!2025',
      role: 'staff',
      staffRole: 'housekeeping',
      isEmailVerified: true,
      status: 'active',
    },
    {
      firstName: 'Demo',
      lastName: 'Guest',
      email: 'demo.guest@luxurystay.com',
      password: 'GuestDemo!2025',
      role: 'guest',
      isEmailVerified: true,
      status: 'active',
      membershipTier: 'gold',
      rewardPoints: 1250,
    },
    {
      firstName: 'Demo',
      lastName: 'GuestTwo',
      email: 'demo.guest2@luxurystay.com',
      password: 'GuestDemo!2025',
      role: 'guest',
      isEmailVerified: false,
      status: 'active',
    },
  ];

  for (const demo of demos) {
    const exists = await User.findOne({ email: demo.email });
    if (!exists) {
      await User.create(demo);
      logger.info(`Demo user seeded: ${demo.email} (${demo.role}${demo.staffRole ? `/${demo.staffRole}` : ''})`);
    }
  }
}

const DEFAULT_SERVICE_CHARGES = [
  { name: 'Room Service', category: 'dining', price: 25 },
  { name: 'Breakfast', category: 'dining', price: 18 },
  { name: 'Spa Treatment', category: 'wellness', price: 120 },
  { name: 'Laundry', category: 'housekeeping', price: 15 },
  { name: 'Minibar', category: 'dining', price: 30 },
  { name: 'Airport Transfer', category: 'transport', price: 65 },
  { name: 'Extra Bed', category: 'room', price: 20 },
  { name: 'Late Check-out', category: 'room', price: 40 },
];

async function seedServiceCharges() {
  for (const charge of DEFAULT_SERVICE_CHARGES) {
    const exists = await ServiceCharge.findOne({ name: charge.name });
    if (!exists) {
      await ServiceCharge.create(charge);
      logger.info(`Service charge seeded: ${charge.name}`);
    }
  }
  await Settings.getSettings();
}

async function seedAll() {
  const admin = await seedAdminUser();
  await seedDemoUsers();
  await seedServiceCharges();
  return admin;
}

module.exports = { seedAdminUser, seedDemoUsers, seedServiceCharges, seedAll };
