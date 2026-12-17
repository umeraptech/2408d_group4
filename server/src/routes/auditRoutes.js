const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const auditController = require('../controllers/auditController');

const router = express.Router();

router.get('/', authenticate, authorize('admin'), auditController.listAuditLogs);

module.exports = router;
