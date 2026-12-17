const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const reportController = require('../controllers/reportController');

const router = express.Router();

router.use(authenticate, authorize('admin', 'manager'));

router.get('/dashboard', reportController.getDashboard);
router.get('/revenue/monthly', authorize('admin'), reportController.revenueMonthly);
router.get('/revenue/by-room-type', authorize('admin'), reportController.revenueByRoomType);
router.get('/bookings/by-source', authorize('admin'), reportController.bookingsBySource);
router.get('/guests/demographics', authorize('admin'), reportController.guestDemographics);
router.get('/occupancy/trend', authorize('admin'), reportController.occupancyTrend);

module.exports = router;
