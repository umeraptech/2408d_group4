const mongoose = require('mongoose');
const Counter = require('./Counter');

const LINE_CATEGORIES = ['room', 'service', 'tax', 'fee'];
const INVOICE_STATUSES = ['draft', 'issued', 'paid', 'partial', 'overdue', 'cancelled'];
const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'online', 'comp', 'other'];

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

const lineItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    category: { type: String, enum: LINE_CATEGORIES, default: 'service' },
    quantity: { type: Number, default: 1, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, default: 0, min: 0 },
  },
  { timestamps: false }
);

const paymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: PAYMENT_METHODS, default: 'card' },
    transactionId: { type: String, trim: true, default: '' },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, trim: true },
    reservation: { type: mongoose.Schema.Types.ObjectId, ref: 'Reservation', required: true },
    guest: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    issuedAt: { type: Date, default: Date.now },
    dueAt: { type: Date },
    lineItems: { type: [lineItemSchema], default: [] },
    subtotal: { type: Number, default: 0, min: 0 },
    taxRate: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    serviceChargeRate: { type: Number, default: 0, min: 0 },
    serviceChargeAmount: { type: Number, default: 0, min: 0 },
    cityTaxAmount: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, default: 0, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: INVOICE_STATUSES, default: 'draft' },
    payments: { type: [paymentSchema], default: [] },
    pdfPublicId: { type: String, default: '' },
    pdfUrl: { type: String, default: '' },
    emailedAt: { type: Date },
  },
  { timestamps: true }
);

invoiceSchema.index({ invoiceNumber: 1 }, { unique: true, sparse: true });
invoiceSchema.index({ guest: 1 });
invoiceSchema.index({ reservation: 1 });
invoiceSchema.index({ status: 1, issuedAt: -1 });

invoiceSchema.pre('validate', async function invoicePreValidate() {
  if (!this.invoiceNumber) {
    const year = new Date().getFullYear();
    const seq = await Counter.next(`invoice-${year}`);
    this.invoiceNumber = `INV-${year}-${String(seq).padStart(4, '0')}`;
  }

  (this.lineItems || []).forEach((item) => {
    item.total = round2((item.quantity || 1) * (item.unitPrice || 0));
  });

  this.subtotal = round2(
    (this.lineItems || [])
      .filter((item) => item.category !== 'tax')
      .reduce((sum, item) => sum + (item.total || 0), 0)
  );

  const taxable = Math.max(this.subtotal - (this.discount || 0), 0);
  this.taxAmount = round2((taxable * (this.taxRate || 0)) / 100);
  this.serviceChargeAmount = round2((taxable * (this.serviceChargeRate || 0)) / 100);
  this.total = round2(taxable + this.taxAmount + this.serviceChargeAmount + (this.cityTaxAmount || 0));

  if (Array.isArray(this.payments) && this.payments.length) {
    this.amountPaid = round2(this.payments.reduce((sum, p) => sum + (p.amount || 0), 0));
  }
});

const Invoice = mongoose.models.Invoice || mongoose.model('Invoice', invoiceSchema);
Invoice.LINE_CATEGORIES = LINE_CATEGORIES;
Invoice.INVOICE_STATUSES = INVOICE_STATUSES;
Invoice.PAYMENT_METHODS = PAYMENT_METHODS;

module.exports = Invoice;
module.exports.LINE_CATEGORIES = LINE_CATEGORIES;
module.exports.INVOICE_STATUSES = INVOICE_STATUSES;
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
