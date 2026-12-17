const { v2: cloudinary } = require('cloudinary');
const { logger } = require('./logger');

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

const isPlaceholder = (v) => !v || v === 'xxx' || v.includes('REPLACE');
const isConfigured = !isPlaceholder(cloudName) && !isPlaceholder(apiKey) && !isPlaceholder(apiSecret);

if (isConfigured) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
} else {
  logger.warn('Cloudinary is not configured (placeholder credentials); image uploads will be unavailable.');
}

module.exports = { cloudinary, isCloudinaryConfigured: isConfigured };
