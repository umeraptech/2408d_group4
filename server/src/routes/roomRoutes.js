const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { uploadSingleImage } = require('../services/uploadService');
const {
  createRoomSchema,
  createRoomTypeSchema,
  updateRoomTypeSchema,
  updateRoomSchema,
  updateRoomStatusSchema,
} = require('../validations/roomValidation');
const roomController = require('../controllers/roomController');

const router = express.Router();

/**
 * @swagger
 * /api/rooms:
 *   get:
 *     summary: List available room types with today's availability count
 *     responses:
 *       200:
 *         description: Room types with counts
 * /api/rooms/availability:
 *   get:
 *     summary: Rooms available for a date range (query checkIn, checkOut, guests, roomType)
 *     responses:
 *       200:
 *         description: Available rooms
 */
router.get('/', roomController.listRoomTypes);
router.get('/inventory', authenticate, authorize('admin', 'manager', 'receptionist', 'housekeeping', 'maintenance'), roomController.getInventory);
router.get('/status-summary', authenticate, authorize('admin', 'manager', 'receptionist'), roomController.getStatusSummary);
router.get('/availability', roomController.getAvailability);

router.post(
  '/types',
  authenticate,
  authorize('admin'),
  uploadSingleImage,
  validate(createRoomTypeSchema),
  roomController.createRoomType
);
router.patch(
  '/types/:id',
  authenticate,
  authorize('admin'),
  uploadSingleImage,
  validate(updateRoomTypeSchema),
  roomController.updateRoomType
);
router.post(
  '/types/:id/images',
  authenticate,
  authorize('admin'),
  uploadSingleImage,
  roomController.addRoomTypeImage
);
router.delete(
  '/types/:id/images/:imageId',
  authenticate,
  authorize('admin'),
  roomController.removeRoomTypeImage
);
router.post(
  '/',
  authenticate,
  authorize('admin', 'manager'),
  uploadSingleImage,
  validate(createRoomSchema),
  roomController.createRoom
);

router.get('/:id', roomController.getRoomById);
router.patch(
  '/:id/status',
  authenticate,
  authorize('admin', 'manager', 'receptionist', 'housekeeping'),
  validate(updateRoomStatusSchema),
  roomController.updateRoomStatus
);
router.patch(
  '/:id',
  authenticate,
  authorize('admin', 'manager'),
  uploadSingleImage,
  validate(updateRoomSchema),
  roomController.updateRoom
);
router.delete('/:id', authenticate, authorize('admin', 'manager'), roomController.deleteRoom);

module.exports = router;
