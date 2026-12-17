const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { updateSettingsSchema, updateIntegrationSchema } = require('../validations/settingValidation');
const settingController = require('../controllers/settingController');

const router = express.Router();

router.use(authenticate, authorize('admin'));
router.get('/', settingController.getSettings);
router.patch('/', validate(updateSettingsSchema), settingController.updateSettings);
router.patch('/integrations/:name', validate(updateIntegrationSchema), settingController.updateIntegration);

module.exports = router;
