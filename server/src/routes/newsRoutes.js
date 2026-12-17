const express = require('express');
const { authenticate, authorize, optionalAuthenticate } = require('../middleware/auth');
const { uploadSingleImage } = require('../services/uploadService');
const newsController = require('../controllers/newsController');

const router = express.Router();

router.get('/', optionalAuthenticate, newsController.listPublished);
router.get('/admin', authenticate, authorize('admin', 'manager'), newsController.listAllAdmin);
router.get('/:id', optionalAuthenticate, newsController.getById);

router.post('/', authenticate, authorize('admin', 'manager'), uploadSingleImage, newsController.create);
router.patch('/:id', authenticate, authorize('admin', 'manager'), uploadSingleImage, newsController.update);
router.delete('/:id', authenticate, authorize('admin'), newsController.delete);

module.exports = router;
