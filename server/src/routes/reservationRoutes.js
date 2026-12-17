const express = require('express');
const { authenticate, optionalAuthenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createReservationSchema,
  updateReservationSchema,
  cancelReservationSchema,
} = require('../validations/reservationValidation');
const reservationController = require('../controllers/reservationController');

const router = express.Router();

router.get('/', authenticate, authorize('admin', 'manager', 'receptionist'), reservationController.listReservations);
router.get('/mine', authenticate, authorize('guest'), reservationController.myReservations);
router.get('/today', authenticate, authorize('admin', 'manager', 'receptionist'), reservationController.todayReservations);
router.get('/stats', authenticate, authorize('admin'), reservationController.reservationStats);

router.post('/', optionalAuthenticate, validate(createReservationSchema), reservationController.createReservation);

router.get('/:id', authenticate, reservationController.getReservation);
router.patch('/:id', authenticate, validate(updateReservationSchema), reservationController.updateReservation);
router.patch(
  '/:id/confirm',
  authenticate,
  authorize('admin', 'manager'),
  reservationController.confirmReservation
);
router.patch(
  '/:id/check-in',
  authenticate,
  authorize('admin', 'manager', 'receptionist'),
  reservationController.checkInReservation
);
router.patch(
  '/:id/check-out',
  authenticate,
  authorize('admin', 'manager', 'receptionist'),
  reservationController.checkOutReservation
);
router.patch(
  '/:id/no-show',
  authenticate,
  authorize('admin', 'manager'),
  reservationController.noShowReservation
);
router.post('/:id/cancel', authenticate, validate(cancelReservationSchema), reservationController.cancelReservation);

module.exports = router;
