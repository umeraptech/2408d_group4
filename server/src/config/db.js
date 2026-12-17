const mongoose = require('mongoose');
const { logger } = require('./logger');
const { seedAll } = require('../seeds/seedAdmin');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectDB(retries = 3) {
  const uri = process.env.MONGO_URI_TEST && process.env.NODE_ENV === 'test'
    ? process.env.MONGO_URI_TEST
    : process.env.MONGO_URI;

  if (!uri) {
    logger.error('MONGO_URI is not set. Copy server/.env.example to server/.env and fill it in.');
    process.exit(1);
  }

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 10,
      });
      logger.info('MongoDB connected');

      try {
        await seedAll();
      } catch (seedErr) {
        logger.error(`Seed failed: ${seedErr.message}`);
      }

      return mongoose.connection;
    } catch (err) {
      logger.error(`MongoDB connection failed (attempt ${attempt}/${retries}): ${err.message}`);
      if (attempt === retries) {
        logger.error('Could not connect to MongoDB. Exiting.');
        process.exit(1);
      }
      await sleep(2000 * attempt);
    }
  }
  return undefined;
}

module.exports = connectDB;
module.exports.connectDB = connectDB;
