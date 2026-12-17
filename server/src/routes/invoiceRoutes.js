const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createInvoiceSchema,
  addLineItemSchema,
  updateLineItemSchema,
  recordPaymentSchema,
} = require('../validations/invoiceValidation');
const invoiceController = require('../controllers/invoiceController');

const router = express.Router();

router.get('/', authenticate, authorize('admin', 'manager', 'receptionist'), invoiceController.listInvoices);
router.get('/stats', authenticate, authorize('admin'), invoiceController.invoiceStats);
router.post('/', authenticate, authorize('admin', 'manager', 'receptionist'), validate(createInvoiceSchema), invoiceController.createInvoice);

router.get('/:id', authenticate, invoiceController.getInvoice);
router.post('/:id/line-item', authenticate, authorize('admin', 'manager', 'receptionist'), validate(addLineItemSchema), invoiceController.addLineItem);
router.patch(
  '/:id/line-item/:itemId',
  authenticate,
  authorize('admin', 'manager', 'receptionist'),
  validate(updateLineItemSchema),
  invoiceController.updateLineItem
);
router.delete('/:id/line-item/:itemId', authenticate, authorize('admin', 'manager', 'receptionist'), invoiceController.removeLineItem);
router.post('/:id/payment', authenticate, authorize('admin', 'manager', 'receptionist'), validate(recordPaymentSchema), invoiceController.recordPayment);
router.post('/:id/email', authenticate, invoiceController.emailInvoice);
router.get('/:id/pdf', authenticate, invoiceController.downloadInvoicePdf);
router.patch('/:id/cancel', authenticate, authorize('admin'), invoiceController.cancelInvoice);

module.exports = router;
