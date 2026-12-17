const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createMaintenanceSchema,
  assignMaintenanceSchema,
  resolveMaintenanceSchema,
} = require('../validations/maintenanceValidation');
const maintenanceController = require('../controllers/maintenanceController');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('admin', 'manager', 'maintenance'), maintenanceController.listRequests);
router.get('/stats', authorize('admin', 'manager'), maintenanceController.requestStats);
router.post('/', authorize('admin', 'staff', 'guest'), validate(createMaintenanceSchema), maintenanceController.createRequest);
router.patch('/:id/assign', authorize('admin', 'manager'), validate(assignMaintenanceSchema), maintenanceController.assignRequest);
router.patch('/:id/start', authorize('admin', 'maintenance'), maintenanceController.startRequest);
router.patch('/:id/resolve', authorize('admin', 'maintenance'), validate(resolveMaintenanceSchema), maintenanceController.resolveRequest);

module.exports = router;
