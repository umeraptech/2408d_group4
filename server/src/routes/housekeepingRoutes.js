const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createTaskSchema,
  assignTaskSchema,
  completeTaskSchema,
} = require('../validations/housekeepingValidation');
const housekeepingController = require('../controllers/housekeepingController');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('admin', 'manager', 'housekeeping'), housekeepingController.listTasks);
router.get('/stats', authorize('admin', 'manager'), housekeepingController.taskStats);
router.get('/team-workload', authorize('admin'), housekeepingController.teamWorkload);
router.get('/my-tasks', authorize('admin', 'housekeeping'), housekeepingController.myTasks);
router.post('/', authorize('admin', 'manager'), validate(createTaskSchema), housekeepingController.createTask);
router.patch('/:id/assign', authorize('admin', 'manager'), validate(assignTaskSchema), housekeepingController.assignTask);
router.patch('/:id/start', authorize('admin', 'housekeeping'), housekeepingController.startTask);
router.patch('/:id/complete', authorize('admin', 'housekeeping'), validate(completeTaskSchema), housekeepingController.completeTask);

module.exports = router;
