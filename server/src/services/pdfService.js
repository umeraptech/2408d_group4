const PDFDocument = require('pdfkit');

const GOLD = '#978667';
const DARK = '#24262d';

function money(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function fmtDate(value) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().slice(0, 10);
}

function guestNameOf(invoice, context) {
  if (context.guestName) return context.guestName;
  const g = context.guest || invoice.guest;
  if (g && typeof g === 'object') return `${g.firstName || ''} ${g.lastName || ''}`.trim();
  return invoice.guestName || '';
}

function generateInvoicePdf(invoice = {}, context = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const left = 48;
    const right = pageWidth - 48;

    doc.fillColor(DARK).fontSize(22).text('LuxuryStay Hospitality', left, 48);
    doc.fontSize(10).fillColor(GOLD).text('HOSPITALITY  ·  EST. EXCELLENCE', { continued: true });
    doc.moveDown(0.4);
    doc.strokeColor(GOLD).lineWidth(1.5).moveTo(left, doc.y).lineTo(right, doc.y).stroke();
    doc.moveDown(1);

    doc.fillColor(DARK).fontSize(16).text('INVOICE', left, doc.y);
    doc.fontSize(11);
    doc.text(`Invoice number:  ${invoice.invoiceNumber || invoice._id || ''}`, { align: 'right' });
    doc.fillColor('#555555');
    doc.fontSize(10);
    doc.text(`Issued: ${fmtDate(invoice.issuedAt || new Date())}`, { align: 'right' });
    if (invoice.dueAt) doc.text(`Due: ${fmtDate(invoice.dueAt)}`, { align: 'right' });
    doc.moveDown(0.5);

    const bookingId = context.bookingId || (invoice.reservation && typeof invoice.reservation === 'object' ? invoice.reservation.bookingId : '');
    const roomNumber =
      context.roomNumber ||
      (context.room && typeof context.room === 'object' ? context.room.roomNumber : '') ||
      (invoice.reservation && typeof invoice.reservation === 'object' && invoice.reservation.room && typeof invoice.reservation.room === 'object'
        ? invoice.reservation.room.roomNumber
        : '');
    doc.fillColor(DARK).fontSize(11);
    const guestName = guestNameOf(invoice, context);
    if (guestName) doc.text(`Billed to:  ${guestName}`);
    if (bookingId) doc.text(`Reservation:  ${bookingId}`);
    if (roomNumber) doc.text(`Room:  ${roomNumber}`);
    doc.moveDown(1);

    const tableTop = doc.y;
    const colDesc = left;
    const colQty = left + 280;
    const colUnit = left + 340;
    const colTotal = right - 80;

    doc.fillColor(DARK).fontSize(10);
    doc.text('Description', colDesc, tableTop);
    doc.text('Qty', colQty, tableTop);
    doc.text('Unit price', colUnit, tableTop);
    doc.text('Total', colTotal, tableTop, { width: 80, align: 'right' });
    doc.strokeColor(GOLD).lineWidth(1).moveTo(left, doc.y + 4).lineTo(right, doc.y + 4).stroke();
    doc.moveDown(0.6);

    const items = invoice.lineItems || invoice.items || [];
    items.forEach((item) => {
      const y = doc.y;
      const lineTotal =
        item.total != null ? item.total : (item.quantity || 1) * (item.unitPrice || item.amount || 0);
      doc.fillColor('#333333').fontSize(10);
      doc.text(String(item.description || item.name || 'Item'), colDesc, y, { width: 270 });
      doc.text(String(item.quantity != null ? item.quantity : 1), colQty, y);
      doc.text(money(item.unitPrice != null ? item.unitPrice : item.amount || 0), colUnit, y);
      doc.text(money(lineTotal), colTotal, y, { width: 80, align: 'right' });
      doc.moveDown(0.7);
    });

    doc.moveDown(0.4);
    doc.strokeColor('#dddddd').lineWidth(0.75).moveTo(left, doc.y).lineTo(right, doc.y).stroke();
    doc.moveDown(0.6);

    const totalsX = right - 210;
    const row = (label, value, bold = false, color = DARK) => {
      const y = doc.y;
      doc.fontSize(bold ? 13 : 10).fillColor(color);
      doc.text(label, totalsX, y, { width: 110 });
      doc.text(value, totalsX + 110, y, { width: 100, align: 'right' });
      doc.moveDown(bold ? 0.2 : 0.45);
    };

    const subtotal =
      invoice.subtotal != null
        ? invoice.subtotal
        : items.reduce((sum, i) => sum + (i.total != null ? i.total : (i.quantity || 1) * (i.unitPrice || 0)), 0);
    row('Subtotal', money(subtotal));
    if (invoice.discount) row('Discount', `-${money(invoice.discount)}`);
    if (invoice.taxAmount) row(`Tax (${invoice.taxRate || 0}%)`, money(invoice.taxAmount));
    if (invoice.serviceChargeAmount) row(`Service charge (${invoice.serviceChargeRate || 0}%)`, money(invoice.serviceChargeAmount));
    if (invoice.cityTaxAmount) row('City tax', money(invoice.cityTaxAmount));
    if (invoice.amountPaid) row('Paid', `-${money(invoice.amountPaid)}`);

    const total =
      invoice.total != null
        ? invoice.total
        : subtotal + (invoice.taxAmount || 0) + (invoice.serviceChargeAmount || 0) + (invoice.cityTaxAmount || 0) - (invoice.discount || 0);
    const balance = total - (invoice.amountPaid || 0);
    doc.moveDown(0.3);
    row('TOTAL', money(total), true, GOLD);
    if (invoice.amountPaid) row('Balance due', money(balance), true, DARK);

    doc.fontSize(10).fillColor('#666666');
    doc.moveDown(2);
    doc.text('Thank you for choosing LuxuryStay Hospitality', left, doc.y, { align: 'center' });
    doc.fontSize(8);
    doc.text('LuxuryStay Hospitality — Hotel Management System', { align: 'center' });

    doc.end();
  });
}

function generateUserDataExportPdf({ user = {}, reservations = [], invoices = [], feedback = [], serviceRequests = [] } = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = 48;
    const right = doc.page.width - 48;
    const exportDate = new Date().toISOString().slice(0, 10);

    const sectionTitle = (title) => {
      if (doc.y > doc.page.height - 120) doc.addPage();
      doc.moveDown(0.7);
      doc.fillColor(DARK).fontSize(13).text(title, left);
      doc.strokeColor(GOLD).lineWidth(0.8).moveTo(left, doc.y + 2).lineTo(right, doc.y + 2).stroke();
      doc.moveDown(0.5);
    };

    // Header
    doc.fillColor(DARK).fontSize(22).text('LuxuryStay Hospitality', left, 48);
    doc.fontSize(10).fillColor(GOLD).text('PERSONAL DATA EXPORT  ·  GDPR ARTICLE 20');
    doc.moveDown(0.4);
    doc.strokeColor(GOLD).lineWidth(1.5).moveTo(left, doc.y).lineTo(right, doc.y).stroke();
    doc.moveDown(0.6);

    // Section 1: Personal Information
    sectionTitle('1. Personal Information');
    const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || '—';
    doc.fontSize(10).fillColor('#333333');
    doc.text(`Name: ${fullName}`);
    doc.text(`Email: ${user.email || '—'}`);
    doc.text(`Phone: ${user.phone || '—'}`);
    doc.text(`Country: ${user.country || '—'}`);
    doc.text(`Membership Tier: ${user.membershipTier || 'silver'}`);
    doc.text(`Reward Points: ${Number(user.rewardPoints || 0).toLocaleString()}`);

    // Section 2: Reservation History
    sectionTitle('2. Reservation History');
    if (!reservations.length) {
      doc.fontSize(10).fillColor('#666666').text('No reservations on record.');
    } else {
      doc.fontSize(9).fillColor(DARK);
      const yHead = doc.y;
      doc.text('Booking ID', left, yHead);
      doc.text('Room', left + 95, yHead);
      doc.text('Dates', left + 200, yHead);
      doc.text('Status', left + 335, yHead);
      doc.text('Amount', right - 75, yHead, { width: 75, align: 'right' });
      doc.moveDown(0.5);
      reservations.forEach((r) => {
        if (doc.y > doc.page.height - 80) doc.addPage();
        const y = doc.y;
        const roomLabel = r.roomType?.name
          ? `${r.roomType.name}${r.room?.roomNumber ? ` (${r.room.roomNumber})` : ''}`
          : r.room?.roomNumber || '—';
        doc.fontSize(9).fillColor('#333333');
        doc.text(r.bookingId || String(r._id).slice(-8), left, y, { width: 90 });
        doc.text(roomLabel, left + 95, y, { width: 100 });
        doc.text(`${fmtDate(r.checkIn)} to ${fmtDate(r.checkOut)}`, left + 200, y, { width: 130 });
        doc.text(String(r.status || '—'), left + 335, y, { width: 80 });
        doc.text(money(r.totalAmount), right - 75, y, { width: 75, align: 'right' });
        doc.moveDown(0.6);
      });
    }

    // Section 3: Invoice History
    sectionTitle('3. Invoice History');
    if (!invoices.length) {
      doc.fontSize(10).fillColor('#666666').text('No invoices on record.');
    } else {
      doc.fontSize(9).fillColor(DARK);
      const yHead = doc.y;
      doc.text('Invoice #', left, yHead);
      doc.text('Date', left + 140, yHead);
      doc.text('Status', left + 280, yHead);
      doc.text('Total', right - 80, yHead, { width: 80, align: 'right' });
      doc.moveDown(0.5);
      invoices.forEach((inv) => {
        if (doc.y > doc.page.height - 80) doc.addPage();
        const y = doc.y;
        doc.fontSize(9).fillColor('#333333');
        doc.text(inv.invoiceNumber || String(inv._id).slice(-8), left, y, { width: 135 });
        doc.text(fmtDate(inv.issuedAt || inv.createdAt), left + 140, y, { width: 130 });
        doc.text(String(inv.status || '—'), left + 280, y, { width: 100 });
        doc.text(money(inv.total), right - 80, y, { width: 80, align: 'right' });
        doc.moveDown(0.6);
      });
    }

    // Section 4: Feedback Submitted
    sectionTitle('4. Feedback Submitted');
    if (!feedback.length) {
      doc.fontSize(10).fillColor('#666666').text('No feedback submitted.');
    } else {
      feedback.forEach((f) => {
        if (doc.y > doc.page.height - 80) doc.addPage();
        const resRef = f.reservation?.bookingId || String(f.reservation || '—');
        const rating = f.ratings?.overall != null ? `${f.ratings.overall}/5` : '—';
        doc.fontSize(9.5).fillColor(DARK).text(`Reservation: ${resRef}  |  Rating: ${rating}  |  Date: ${fmtDate(f.createdAt)}`);
        if (f.comment) {
          doc.fontSize(9).fillColor('#444444').text(`Comment: ${f.comment}`);
        }
        doc.moveDown(0.4);
      });
    }

    // Section 5: Service Requests
    sectionTitle('5. Service Requests');
    if (!serviceRequests.length) {
      doc.fontSize(10).fillColor('#666666').text('No service requests on record.');
    } else {
      doc.fontSize(9).fillColor(DARK);
      const yHead = doc.y;
      doc.text('Type', left, yHead);
      doc.text('Details', left + 120, yHead);
      doc.text('Status', left + 335, yHead);
      doc.text('Date', right - 80, yHead, { width: 80, align: 'right' });
      doc.moveDown(0.5);
      serviceRequests.forEach((sr) => {
        if (doc.y > doc.page.height - 80) doc.addPage();
        const y = doc.y;
        doc.fontSize(9).fillColor('#333333');
        doc.text(String(sr.serviceType || '—').replace(/_/g, ' '), left, y, { width: 115 });
        doc.text(String(sr.details || '—'), left + 120, y, { width: 210 });
        doc.text(String(sr.status || '—'), left + 335, y, { width: 80 });
        doc.text(fmtDate(sr.createdAt), right - 80, y, { width: 80, align: 'right' });
        doc.moveDown(0.6);
      });
    }

    // Footer
    doc.moveDown(1.5);
    doc.strokeColor('#dddddd').lineWidth(0.75).moveTo(left, doc.y).lineTo(right, doc.y).stroke();
    doc.moveDown(0.5);
    doc.fontSize(8.5).fillColor('#666666').text(
      `Data exported on ${exportDate} pursuant to GDPR Article 20 (Right to data portability)`,
      left,
      doc.y,
      { align: 'center' }
    );

    doc.end();
  });
}

module.exports = { generateInvoicePdf, generateInvoicePdfBuffer: generateInvoicePdf, generateUserDataExportPdf };
