const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createFeedbackSchema, replyFeedbackSchema } = require('../validations/feedbackValidation');
const feedbackController = require('../controllers/feedbackController');

const router = express.Router();

router.get('/', feedbackController.listFeedback);
router.get('/mine', authenticate, authorize('guest'), feedbackController.myFeedback);
router.get('/stats', authenticate, authorize('admin', 'manager'), feedbackController.feedbackStats);
router.post('/', authenticate, authorize('guest'), validate(createFeedbackSchema), feedbackController.createFeedback);
router.patch('/:id/reply', authenticate, authorize('admin', 'manager'), validate(replyFeedbackSchema), feedbackController.replyFeedback);

module.exports = router;
