const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createServiceChargeSchema, updateServiceChargeSchema } = require('../validations/serviceValidation');
const serviceChargeController = require('../controllers/serviceChargeController');

const router = express.Router();

router.get('/', authenticate, authorize('admin', 'staff'), serviceChargeController.listServiceCharges);
router.post('/', authenticate, authorize('admin'), validate(createServiceChargeSchema), serviceChargeController.createServiceCharge);
router.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(updateServiceChargeSchema),
  serviceChargeController.updateServiceCharge
);
router.delete('/:id', authenticate, authorize('admin'), serviceChargeController.deleteServiceCharge);

module.exports = router;
