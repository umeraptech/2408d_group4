const multer = require('multer');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');
const { ApiError } = require('../utils/errors');

const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

// Magic-byte signatures — mimetypes are client-supplied and spoofable.
const IMAGE_SIGNATURES = [
  { mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: 'image/png',
    test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  },
  {
    mime: 'image/gif',
    test: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38,
  },
  {
    mime: 'image/webp',
    test: (b) =>
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45,
  },
  {
    mime: 'image/avif',
    test: (b) => b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70,
  },
];

function sniffImageMime(buffer) {
  if (!buffer || buffer.length < 4) return null;
  const found = IMAGE_SIGNATURES.find((sig) => sig.test(buffer));
  return found ? found.mime : null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    if (file.mimetype && ALLOWED_IMAGE_MIMES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new ApiError(400, 'Only JPEG, PNG, WebP, GIF or AVIF images are allowed'), false);
    }
  },
});

// Second line of defence: verify the actual bytes after multer has the file.
function verifyImageBytes(req, res, next) {
  if (!req.file) return next();
  const sniffed = sniffImageMime(req.file.buffer);
  if (!sniffed || sniffed !== req.file.mimetype) {
    return next(new ApiError(400, 'File content does not match an allowed image type'));
  }
  req.file.detectedMime = sniffed;
  return next();
}

function uploadToCloudinary(file, folder = 'rooms') {
  return new Promise((resolve, reject) => {
    if (!file || !file.buffer) {
      return reject(new ApiError(400, 'No image file provided'));
    }
    if (!isCloudinaryConfigured) {
      return reject(new ApiError(503, 'Image upload is not configured on this server'));
    }

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `luxurystay/${folder}`,
        resource_type: 'image',
        transformation: [{ width: 1200, crop: 'limit', quality: 'auto' }],
      },
      (err, result) => {
        if (err) return reject(new ApiError(400, `Image upload failed: ${err.message}`));
        return resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(file.buffer);
    return undefined;
  });
}

function uploadBufferToCloudinary(buffer, folder = 'invoices', publicId) {
  return new Promise((resolve, reject) => {
    if (!buffer) return reject(new ApiError(400, 'No file buffer provided'));
    if (!isCloudinaryConfigured) {
      return reject(new ApiError(503, 'Cloudinary is not configured on this server'));
    }
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `luxurystay/${folder}`,
        resource_type: 'raw',
        format: 'pdf',
        ...(publicId ? { public_id: publicId } : {}),
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
    return undefined;
  });
}

function deleteFromCloudinary(publicId) {
  if (!publicId || !isCloudinaryConfigured) return Promise.resolve();
  return new Promise((resolve, reject) => {
    cloudinary.uploader.destroy(publicId, (err, result) => {
      if (err) return reject(err);
      return resolve(result);
    });
  });
}

async function uploadSingleImage(req, res, next) {
  // JSON (non-multipart) requests skip multer entirely — busboy would
  // otherwise stall on an already-consumed body stream.
  if (!req.is('multipart/form-data')) return next();
  upload.single('image')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(400, 'Image must be 10MB or smaller'));
      }
      return next(err);
    }
    return verifyImageBytes(req, res, next);
  });
}

module.exports = { upload, uploadToCloudinary, uploadBufferToCloudinary, deleteFromCloudinary, uploadSingleImage, sniffImageMime, verifyImageBytes };
