const Invoice = require('../models/Invoice');
const RoomType = require('../models/RoomType');
const Room = require('../models/Room');
const Setting = require('../models/Setting');
const Reservation = require('../models/Reservation');
const { generateInvoicePdf } = require('./pdfService');
const { uploadBufferToCloudinary } = require('./uploadService');
const { isCloudinaryConfigured } = require('../config/cloudinary');
const { sendInvoiceEmail } = require('./emailService');
const { logger } = require('../config/logger');

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

async function roomTypeName(reservation) {
  if (reservation.roomType && typeof reservation.roomType === 'object' && reservation.roomType.name) {
    return reservation.roomType.name;
  }
  const type = await RoomType.findById(reservation.roomType);
  return type ? type.name : 'Room';
}

function buildLineItems(reservation, typeName) {
  const items = [
    {
      description: `${typeName} — ${reservation.nights} night(s)`,
      category: 'room',
      quantity: reservation.nights,
      unitPrice: reservation.priceAtBooking,
    },
  ];
  (reservation.services || []).forEach((s) => {
    items.push({
      description: s.description,
      category: 'service',
      quantity: s.quantity || 1,
      unitPrice: s.unitPrice,
    });
  });
  return items;
}

async function loadTaxConfig() {
  const settings = await Setting.getDocument();
  return {
    taxRate: settings.taxes?.roomTaxPct ?? 0,
    serviceChargeRate: settings.taxes?.serviceChargePct ?? 0,
    cityTaxPerNight: settings.taxes?.cityTaxPerNight ?? 0,
  };
}

async function syncDraftInvoiceFromReservation(invoice, reservation) {
  const name = await roomTypeName(reservation);
  invoice.lineItems = buildLineItems(reservation, name);
  if (invoice.status === 'draft') {
    // Draft invoices track the current Settings; rates are snapshotted onto the
    // invoice at creation and only refreshed while it is still a draft, so
    // issued/paid historical invoices never change when settings are updated.
    const cfg = await loadTaxConfig();
    invoice.taxRate = cfg.taxRate || 0;
    invoice.serviceChargeRate = cfg.serviceChargeRate || 0;
    invoice.cityTaxAmount = round2((cfg.cityTaxPerNight || 0) * (reservation.nights || 0));
  }
  await invoice.save();
  return invoice;
}

async function generateFromReservation(reservation, { finalize = false } = {}) {
  let invoice = await Invoice.findOne({ reservation: reservation._id });

  if (!invoice) {
    const cfg = await loadTaxConfig();
    const name = await roomTypeName(reservation);
    invoice = await Invoice.create({
      reservation: reservation._id,
      guest: reservation.guest,
      issuedAt: new Date(),
      lineItems: buildLineItems(reservation, name),
      taxRate: cfg.taxRate || 0,
      serviceChargeRate: cfg.serviceChargeRate || 0,
      cityTaxAmount: round2((cfg.cityTaxPerNight || 0) * (reservation.nights || 0)),
      status: 'draft',
    });
  }

  if (finalize && invoice.status !== 'paid' && invoice.status !== 'cancelled') {
    invoice.status = invoice.amountPaid > 0 ? 'partial' : 'issued';
    invoice.dueAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await invoice.save();

    const pdfBuffer = await buildInvoicePdfBuffer(invoice, reservation);

    try {
      const guest = await require('../models/User').findById(invoice.guest);
      if (guest) {
        await sendInvoiceEmail(guest, pdfBuffer, invoice);
        invoice.emailedAt = new Date();
        await invoice.save();
      }
    } catch (err) {
      logger.error(`Failed to email invoice ${invoice.invoiceNumber}: ${err.message}`);
    }
  }

  return invoice;
}

async function buildInvoicePdfBuffer(invoice, reservation) {
  const User = require('../models/User');
  const guest = invoice.guest && typeof invoice.guest === 'object' ? invoice.guest : await User.findById(invoice.guest);
  let resDoc = reservation;
  if (!resDoc && invoice.reservation) {
    resDoc = await Reservation.findById(invoice.reservation).populate('room').populate('roomType');
  }
  const roomNumber =
    (resDoc && resDoc.room && typeof resDoc.room === 'object' ? resDoc.room.roomNumber : '') || '';
  return generateInvoicePdf(invoice, {
    guest,
    guestName: guest ? `${guest.firstName} ${guest.lastName}`.trim() : '',
    bookingId: resDoc ? resDoc.bookingId : '',
    roomNumber,
    room: resDoc ? resDoc.room : undefined,
  });
}

async function persistPdf(invoice, pdfBuffer) {
  if (!isCloudinaryConfigured) {
    logger.warn('Cloudinary not configured; invoice PDF generated locally but not uploaded.');
    return invoice;
  }
  try {
    const uploaded = await uploadBufferToCloudinary(
      pdfBuffer,
      'invoices',
      `invoice-${invoice.invoiceNumber}`
    );
    invoice.pdfUrl = uploaded.url;
    invoice.pdfPublicId = uploaded.publicId;
    await invoice.save();
  } catch (err) {
    logger.error(`Invoice PDF upload failed for ${invoice.invoiceNumber}: ${err.message}`);
  }
  return invoice;
}

function recomputeStatus(invoice) {
  if (invoice.status === 'cancelled' || invoice.status === 'paid') return invoice.status;
  if ((invoice.amountPaid || 0) >= (invoice.total || 0) && invoice.total > 0) return 'paid';
  if ((invoice.amountPaid || 0) > 0) return 'partial';
  return invoice.status === 'partial' ? 'issued' : invoice.status;
}

function roundTotal(invoice) {
  return round2(invoice.total || 0);
}

module.exports = {
  generateFromReservation,
  buildInvoicePdfBuffer,
  persistPdf,
  syncDraftInvoiceFromReservation,
  recomputeStatus,
  roundTotal,
  loadTaxConfig,
};
