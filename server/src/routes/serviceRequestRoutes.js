const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createServiceRequestSchema,
  updateServiceRequestStatusSchema,
  assignServiceRequestSchema,
} = require('../validations/serviceRequestValidation');
const serviceRequestController = require('../controllers/serviceRequestController');

const router = express.Router();

router.get('/', authenticate, authorize('admin', 'staff'), serviceRequestController.listServiceRequests);
router.get('/mine', authenticate, authorize('guest'), serviceRequestController.myServiceRequests);
router.post('/', authenticate, authorize('guest'), validate(createServiceRequestSchema), serviceRequestController.createServiceRequest);
router.patch(
  '/:id/status',
  authenticate,
  authorize('admin', 'staff'),
  validate(updateServiceRequestStatusSchema),
  serviceRequestController.updateServiceRequestStatus
);
router.patch(
  '/:id/assign',
  authenticate,
  authorize('admin', 'manager'),
  validate(assignServiceRequestSchema),
  serviceRequestController.assignServiceRequest
);

module.exports = router;
