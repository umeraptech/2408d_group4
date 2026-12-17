require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { logger } = require('../config/logger');
const { seedAll } = require('./seedAdmin');
const { seedDemoData } = require('./seedDemo');

(async () => {
  try {
    await connectDB();
    await seedAll();
    await seedDemoData();
    logger.info('Seed complete.');
  } catch (err) {
    logger.error(`Seed failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
