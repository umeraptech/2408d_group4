const Invoice = require('../models/Invoice');
const Reservation = require('../models/Reservation');
const User = require('../models/User');
const ServiceCharge = require('../models/ServiceCharge');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const invoiceService = require('../services/invoiceService');
const { sendInvoiceEmail } = require('../services/emailService');
const { notify } = require('../services/notificationService');
const { notifyDashboard } = require('../services/reportCache');

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit };
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function applyPopulates(query) {
  return query.populate('guest').populate({
    path: 'reservation',
    populate: [{ path: 'room' }, { path: 'roomType' }],
  });
}

function assertCanView(req, invoice) {
  if (!req.user) throw new ApiError(401, 'Authentication required');
  if (req.user.role === 'guest' && String(invoice.guest?._id || invoice.guest) !== String(req.user.id)) {
    throw new ApiError(403, 'You do not have permission to access this invoice');
  }
}

function assertEditable(invoice) {
  if (['paid', 'cancelled'].includes(invoice.status)) {
    throw new ApiError(400, `A ${invoice.status} invoice cannot be modified`);
  }
}

function endOfDay(d) {
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end;
}

const listInvoices = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.guest) filter.guest = req.query.guest;
  if (req.query.from || req.query.to) {
    filter.issuedAt = {};
    if (req.query.from) filter.issuedAt.$gte = new Date(req.query.from);
    if (req.query.to) filter.issuedAt.$lte = endOfDay(new Date(req.query.to));
  }

  const [invoices, total] = await Promise.all([
    applyPopulates(Invoice.find(filter)).sort('-issuedAt').skip((page - 1) * limit).limit(limit),
    Invoice.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { invoices, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Invoices retrieved'
    )
  );
});

const invoiceStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = endOfDay(now);

  const [revenueRows, outstandingRows, adrRows, collectedRows, byStatusRows] = await Promise.all([
    Invoice.aggregate([
      { $match: { status: 'paid', issuedAt: { $gte: monthStart } } },
      { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate([
      { $match: { status: { $in: ['issued', 'partial', 'overdue'] } } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$total', '$amountPaid'] } }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate([
      { $unwind: '$lineItems' },
      { $match: { 'lineItems.category': 'room' } },
      { $group: { _id: null, avg: { $avg: '$lineItems.unitPrice' } } },
    ]),
    Invoice.aggregate([
      { $unwind: '$payments' },
      { $match: { 'payments.paidAt': { $gte: dayStart, $lte: dayEnd } } },
      { $group: { _id: null, total: { $sum: '$payments.amount' } } },
    ]),
    Invoice.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const byStatus = {};
  byStatusRows.forEach((r) => { byStatus[r._id] = r.count; });

  return res.status(200).json(
    ApiResponse.success(
      {
        totalRevenueMTD: round2(revenueRows[0]?.total || 0),
        outstanding: round2(outstandingRows[0]?.total || 0),
        avgDailyRate: round2(adrRows[0]?.avg || 0),
        collectedToday: round2(collectedRows[0]?.total || 0),
        byStatus,
      },
      'Invoice stats retrieved'
    )
  );
});

const getInvoice = asyncHandler(async (req, res) => {
  const invoice = await applyPopulates(Invoice.findById(req.params.id));
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  assertCanView(req, invoice);
  return res.status(200).json(ApiResponse.success({ invoice }, 'Invoice retrieved'));
});

const createInvoice = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.body.reservationId);
  if (!reservation) throw new ApiError(404, 'Reservation not found');

  const existing = await Invoice.findOne({ reservation: reservation._id });
  if (existing) {
    return res.status(200).json(ApiResponse.success({ invoice: existing }, 'Invoice already exists for this reservation'));
  }

  const invoice = await invoiceService.generateFromReservation(reservation);
  return res.status(201).json(ApiResponse.success({ invoice }, 'Invoice created', 201));
});

async function buildLineItemFromBody(body) {
  if (body.serviceChargeId) {
    const charge = await ServiceCharge.findById(body.serviceChargeId);
    if (!charge || !charge.isActive) throw new ApiError(400, 'Invalid service charge');
    return {
      description: charge.name,
      category: 'service',
      quantity: body.quantity || 1,
      unitPrice: charge.price,
    };
  }
  if (!body.description || body.unitPrice == null) {
    throw new ApiError(400, 'description and unitPrice are required (or provide serviceChargeId)');
  }
  return {
    description: body.description,
    category: body.category || 'service',
    quantity: body.quantity || 1,
    unitPrice: body.unitPrice,
  };
}

const addLineItem = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  assertEditable(invoice);

  invoice.lineItems.push(await buildLineItemFromBody(req.body));
  await invoice.save();

  return res.status(201).json(ApiResponse.success({ invoice }, 'Line item added', 201));
});

const updateLineItem = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  assertEditable(invoice);

  const item = invoice.lineItems.id(req.params.itemId);
  if (!item) throw new ApiError(404, 'Line item not found');

  ['description', 'category', 'quantity', 'unitPrice'].forEach((field) => {
    if (req.body[field] !== undefined) item[field] = req.body[field];
  });
  await invoice.save();

  return res.status(200).json(ApiResponse.success({ invoice }, 'Line item updated'));
});

const removeLineItem = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  assertEditable(invoice);

  const item = invoice.lineItems.id(req.params.itemId);
  if (!item) throw new ApiError(404, 'Line item not found');
  item.deleteOne();
  await invoice.save();

  return res.status(200).json(ApiResponse.success({ invoice }, 'Line item removed'));
});

const recordPayment = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  if (invoice.status === 'cancelled') throw new ApiError(400, 'A cancelled invoice cannot receive payments');
  if (invoice.status === 'paid') throw new ApiError(400, 'Invoice is already paid');

  const amount = round2(req.body.amount);
  const remaining = round2((invoice.total || 0) - (invoice.amountPaid || 0));
  if (amount > remaining) {
    throw new ApiError(400, `Payment exceeds outstanding balance of ${remaining}`);
  }

  invoice.payments.push({
    amount,
    method: req.body.method || 'card',
    transactionId: req.body.transactionId || '',
    paidAt: new Date(),
  });
  await invoice.save();

  invoice.status = invoice.amountPaid >= invoice.total && invoice.total > 0 ? 'paid' : 'partial';
  await invoice.save();

  if (invoice.reservation) {
    await Reservation.findByIdAndUpdate(invoice.reservation, ({
      paymentStatus: invoice.status === 'paid' ? 'paid' : 'partial',
    }));
  }

  await notify(String(invoice.guest?._id || invoice.guest), {
    type: 'payment',
    title: invoice.status === 'paid' ? `Invoice ${invoice.invoiceNumber} paid` : `Payment received for ${invoice.invoiceNumber}`,
    message: `$${Number(amount).toFixed(2)} received via ${req.body.method || 'card'}.`,
    link: '/guest/bookings',
  });
  if (invoice.status === 'paid') {
    await notify('admin', {
      type: 'payment',
      title: `Invoice ${invoice.invoiceNumber} paid in full`,
      message: `$${Number(invoice.total).toFixed(2)} collected.`,
      link: '/dashboard/billing',
    });
  }
  notifyDashboard('invoice:payment');

  return res.status(200).json(ApiResponse.success({ invoice }, 'Payment recorded'));
});

const emailInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  assertCanView(req, invoice);

  const guest = await User.findById(invoice.guest);
  if (!guest) throw new ApiError(404, 'Guest not found');

  const buffer = await invoiceService.buildInvoicePdfBuffer(invoice);
  await sendInvoiceEmail(guest, buffer, invoice);

  invoice.emailedAt = new Date();
  await invoice.save();

  return res.status(200).json(ApiResponse.success({ emailed: true, emailedAt: invoice.emailedAt }, 'Invoice emailed to guest'));
});

const downloadInvoicePdf = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  assertCanView(req, invoice);

  const buffer = await invoiceService.buildInvoicePdfBuffer(invoice);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="invoice-${invoice.invoiceNumber || 'invoice'}.pdf"`);
  return res.status(200).send(buffer);
});

const cancelInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  if (invoice.status === 'paid') {
    throw new ApiError(400, 'A paid invoice cannot be cancelled');
  }
  invoice.status = 'cancelled';
  await invoice.save();
  return res.status(200).json(ApiResponse.success({ invoice }, 'Invoice cancelled'));
});

module.exports = {
  listInvoices,
  invoiceStats,
  getInvoice,
  createInvoice,
  addLineItem,
  updateLineItem,
  removeLineItem,
  recordPayment,
  emailInvoice,
  downloadInvoicePdf,
  cancelInvoice,
};
