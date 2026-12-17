const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createStaffSchema,
  updateUserSchema,
  updateStatusSchema,
  updateDutySchema,
  upgradeMembershipSchema,
} = require('../validations/userValidation');
const userController = require('../controllers/userController');
const { uploadSingleImage } = require('../services/uploadService');

const router = express.Router();

router.get('/staff/featured', userController.getFeaturedStaff);

router.use(authenticate);

router.get('/', authorize('admin'), userController.listUsers);
router.get('/staff/directory', authorize('admin', 'manager'), userController.listStaffDirectory);
router.get('/guests/directory', authorize('admin', 'manager', 'receptionist'), userController.listGuestDirectory);
router.post('/staff', authorize('admin'), validate(createStaffSchema), userController.createStaff);
router.patch('/me/avatar', uploadSingleImage, userController.uploadMyAvatar);
router.get('/me/export', userController.exportMyData);
router.delete('/me', userController.deleteMyAccount);
router.post('/me/upgrade-membership', validate(upgradeMembershipSchema), userController.upgradeMembership);
router.patch('/:id/avatar', authorize('admin'), uploadSingleImage, userController.uploadAvatar);
router.get('/:id', userController.getUser);
router.patch('/:id', validate(updateUserSchema), userController.updateUser);
router.delete('/:id', authorize('admin'), userController.deleteUser);
router.patch('/:id/status', authorize('admin'), validate(updateStatusSchema), userController.updateUserStatus);
router.patch('/:id/duty', validate(updateDutySchema), userController.updateDuty);

module.exports = router;
