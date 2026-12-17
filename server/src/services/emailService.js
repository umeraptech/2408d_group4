const nodemailer = require('nodemailer');
const { logger } = require('../config/logger');

let transporter;

const isPlaceholder = (v) => !v || v.includes('your_') || v.includes('REPLACE') || v.includes('xxxxxxxx');

function isEmailConfigured() {
  return !isPlaceholder(process.env.ADMIN_GMAIL) && !isPlaceholder(process.env.ADMIN_GMAIL_APP_PASSWORD);
}

function getTransporter() {
  const user = process.env.ADMIN_GMAIL;
  const pass = process.env.ADMIN_GMAIL_APP_PASSWORD;

  if (isEmailConfigured()) {
    if (!transporter || transporter._configuredUser !== user || transporter._configuredPass !== pass) {
      transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
      });
      transporter._configuredUser = user;
      transporter._configuredPass = pass;
    }
    return transporter;
  }

  if (!transporter) {
    logger.warn('Gmail is not configured (ADMIN_GMAIL / ADMIN_GMAIL_APP_PASSWORD); emails will use dev jsonTransport instead of sending.');
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

function senderName() {
  return 'LuxuryStay Hospitality';
}

function emailLayout(heading, bodyHtml) {
  return `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#faf8f5;color:#24262d;border:1px solid #ebe6dd;border-radius:10px;overflow:hidden">
    <div style="background:#24262d;color:#c9a96a;padding:22px;text-align:center;font-size:22px;letter-spacing:1px">LuxuryStay Hospitality</div>
    <div style="padding:28px">
      <h2 style="color:#978667;margin-top:0">${heading}</h2>
      ${bodyHtml}
    </div>
    <div style="background:#24262d;color:#8a8f99;padding:14px;text-align:center;font-size:12px">LuxuryStay Hospitality — Hotel Management System</div>
  </div>`;
}

async function sendEmail({ to, subject, html, text, attachments }) {
  const user = process.env.ADMIN_GMAIL;
  const from = !isPlaceholder(user) ? `${senderName()} <${user}>` : `${senderName()} <noreply@luxurystay.com>`;
  logger.info(`Attempting to send email to ${to} (${subject})...`);
  try {
    const info = await getTransporter().sendMail({ from, to, subject, html, text, attachments });
    logger.info(`Email sent to ${to}: ${info.messageId}`);
    return info;
  } catch (err) {
    logger.error(`Email failed to ${to}: ${err.message}`);
    throw err;
  }
}

async function sendVerificationEmail(user) {
  const code = user.generateEmailVerifyCode();
  await user.save();
  return sendEmail({
    to: user.email,
    subject: 'Your LuxuryStay verification code',
    text: `Your LuxuryStay verification code is: ${code}. It expires in 10 minutes.`,
    html: emailLayout(
      'Please verify your email',
      `<p>Hello ${user.firstName},</p>
       <p>Use this 6-digit code to verify your LuxuryStay account. It expires in 10 minutes.</p>
       <p style="text-align:center;font-size:36px;font-weight:bold;letter-spacing:8px;color:#24262d;margin:24px 0">${code}</p>
       <p>If you did not create this account, please ignore this email.</p>`
    ),
  });
}

async function sendPasswordResetEmail(user, rawToken) {
  const url = `${process.env.CLIENT_URL || 'http://localhost:5173'}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
  return sendEmail({
    to: user.email,
    subject: 'Reset your LuxuryStay password',
    text: `Reset your password using this link: ${url}. It expires in 30 minutes.`,
    html: emailLayout(
      'Password reset',
      `<p>Hello ${user.firstName},</p>
       <p>We received a request to reset your password. This link expires in 30 minutes:</p>
       <p style="text-align:center;margin:24px 0"><a href="${url}" style="background:#978667;color:#fff;padding:12px 26px;border-radius:6px;text-decoration:none;font-weight:bold">Reset password</a></p>
       <p>If you did not request this, please ignore this email.</p>`
    ),
  });
}

async function sendWelcomeEmail(user) {
  const roomsUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/rooms`;
  return sendEmail({
    to: user.email,
    subject: 'Welcome to LuxuryStay Hospitality',
    text: `Welcome to LuxuryStay, ${user.firstName}. Your account is verified. Explore rooms: ${roomsUrl}`,
    html: emailLayout(
      `Welcome to LuxuryStay, ${user.firstName}!`,
      `<p>Your LuxuryStay account is now verified — welcome aboard. We look forward to hosting you.</p>
       <p>Your membership tier: <strong>${user.membershipTier || 'silver'}</strong></p>
       <p style="text-align:center;margin:20px 0"><a href="${roomsUrl}" style="background:#978667;color:#fff;padding:12px 26px;border-radius:6px;text-decoration:none;font-weight:bold">Explore Rooms</a></p>`
    ),
  });
}

function fmtDate(value) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().slice(0, 10);
}

function bookingLines(booking = {}) {
  const roomTypeName =
    (booking.roomType && typeof booking.roomType === 'object' ? booking.roomType.name : booking.roomType) || '';
  const roomNumber =
    (booking.room && typeof booking.room === 'object' ? booking.room.roomNumber : booking.roomNumber) || '';
  const total = booking.totalAmount != null ? booking.totalAmount : booking.total;
  const lines = [
    `<p>Booking ID: <strong>${booking.bookingId || booking.reference || booking._id || ''}</strong></p>`,
    booking.checkIn ? `<p>Check-in: <strong>${fmtDate(booking.checkIn)}</strong></p>` : '',
    booking.checkOut ? `<p>Check-out: <strong>${fmtDate(booking.checkOut)}</strong></p>` : '',
    booking.nights ? `<p>Nights: <strong>${booking.nights}</strong></p>` : '',
    roomTypeName ? `<p>Room type: <strong>${roomTypeName}</strong></p>` : '',
    roomNumber ? `<p>Room: <strong>${roomNumber}</strong></p>` : '',
    total != null ? `<p>Total: <strong>$${Number(total).toFixed(2)}</strong></p>` : '',
  ].join('');
  return lines;
}

async function sendBookingConfirmation(user, booking = {}) {
  const ref = booking.bookingId || booking.reference || booking._id || '';
  return sendEmail({
    to: user.email,
    subject: `LuxuryStay booking confirmed ${ref}`,
    text: `Your LuxuryStay booking ${ref} is confirmed. Check-in ${fmtDate(booking.checkIn)}, check-out ${fmtDate(booking.checkOut)}.`,
    html: emailLayout(
      'Booking confirmed',
      `<p>Hello ${user.firstName},</p><p>Your booking is confirmed. We look forward to welcoming you.</p>${bookingLines(booking)}`
    ),
  });
}

async function sendCheckInConfirmation(user, reservation = {}) {
  const ref = reservation.bookingId || reservation._id || '';
  const keyBlock = reservation.keyCode
    ? `<p>Your room key code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px;margin:8px 0">${reservation.keyCode}</p><p>Enter this code on the room keypad to unlock your door.</p>`
    : '';
  return sendEmail({
    to: user.email,
    subject: `Welcome to LuxuryStay — checked in ${ref}`,
    text: `You have checked in for booking ${ref}.${reservation.keyCode ? ` Your room key code is: ${reservation.keyCode}.` : ''} Enjoy your stay.`,
    html: emailLayout(
      'Checked in — welcome!',
      `<p>Hello ${user.firstName},</p><p>Welcome to LuxuryStay. Your stay has begun.</p>${bookingLines(reservation)}${keyBlock}`
    ),
  });
}

async function sendCancellationEmail(user, reservation = {}) {
  const ref = reservation.bookingId || reservation._id || '';
  return sendEmail({
    to: user.email,
    subject: `LuxuryStay booking cancelled ${ref}`,
    text: `Your LuxuryStay booking ${ref} has been cancelled.`,
    html: emailLayout(
      'Booking cancelled',
      `<p>Hello ${user.firstName},</p><p>Your booking has been cancelled.</p>${bookingLines(reservation)}${reservation.cancellationReason ? `<p>Reason: <strong>${reservation.cancellationReason}</strong></p>` : ''}<p>If this was a mistake, please contact us to rebook.</p>`
    ),
  });
}

async function sendInvoiceEmail(guest, invoicePdfBuffer, invoice = {}) {
  const ref = invoice.invoiceNumber || invoice._id || 'invoice';
  const total = invoice.total != null ? Number(invoice.total).toFixed(2) : null;
  const dueAt = invoice.dueAt ? fmtDate(invoice.dueAt) : '';
  const bookingsUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/guest/bookings`;
  return sendEmail({
    to: guest.email,
    subject: `Your invoice from LuxuryStay — ${ref}`,
    text: `Please find your LuxuryStay invoice ${ref} attached.${total ? ` Total: $${total}.` : ''}${dueAt ? ` Due: ${dueAt}.` : ''}`,
    html: emailLayout(
      'Your invoice from LuxuryStay',
      `<p>Hello ${guest.firstName},</p>
       <p>Thank you for staying with us. Your final invoice is attached as a PDF.</p>
       <p>Invoice number: <strong>${ref}</strong>${total ? `<br/>Total amount: <strong>$${total}</strong>` : ''}${dueAt ? `<br/>Due date: <strong>${dueAt}</strong>` : ''}</p>
       <p style="text-align:center;margin:20px 0"><a href="${bookingsUrl}" style="background:#978667;color:#fff;padding:12px 26px;border-radius:6px;text-decoration:none;font-weight:bold">View Invoice</a></p>`
    ),
    attachments: [
      {
        filename: `luxurystay-invoice-${ref}.pdf`,
        content: invoicePdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });
}

function fmtDateTime(value) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

async function sendCheckInReminderEmail(user, reservation = {}) {
  const bookingsUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/guest/bookings`;
  const roomNumber =
    (reservation.room && typeof reservation.room === 'object' ? reservation.room.roomNumber : reservation.roomNumber) || '';
  const when = fmtDateTime(reservation.checkIn);
  return sendEmail({
    to: user.email,
    subject: 'Your check-in at LuxuryStay is tomorrow',
    text: `Dear ${user.firstName}, your check-in${roomNumber ? ` for room ${roomNumber}` : ''} is scheduled for tomorrow${when ? ` (${when})` : ''}. Booking ID: ${reservation.bookingId || ''}. We look forward to welcoming you.`,
    html: emailLayout(
      'Your check-in is tomorrow',
      `<p>Dear ${user.firstName},</p>
       <p>Your check-in${roomNumber ? ` for room <strong>${roomNumber}</strong>` : ''} is scheduled for tomorrow${when ? ` at <strong>${when}</strong>` : ''}.</p>
       <p>Booking ID: <strong>${reservation.bookingId || ''}</strong></p>
       <p>We look forward to welcoming you.</p>
       <p style="text-align:center;margin:20px 0"><a href="${bookingsUrl}" style="background:#978667;color:#fff;padding:12px 26px;border-radius:6px;text-decoration:none;font-weight:bold">View Booking</a></p>`
    ),
  });
}

async function sendCheckOutReminderEmail(user, reservation = {}) {
  const bookingsUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/guest/bookings`;
  const when = fmtDateTime(reservation.checkOut);
  return sendEmail({
    to: user.email,
    subject: 'Your check-out at LuxuryStay is tomorrow',
    text: `Dear ${user.firstName}, your check-out is scheduled for tomorrow${when ? ` (${when})` : ''}. Please ensure all belongings are packed. Your final invoice will be emailed to you upon check-out. Booking ID: ${reservation.bookingId || ''}.`,
    html: emailLayout(
      'Your check-out is tomorrow',
      `<p>Dear ${user.firstName},</p>
       <p>Your check-out is scheduled for tomorrow${when ? ` at <strong>${when}</strong>` : ''}. Please ensure all belongings are packed.</p>
       <p>Your final invoice will be emailed to you upon check-out.</p>
       <p style="text-align:center;margin:20px 0"><a href="${bookingsUrl}" style="background:#978667;color:#fff;padding:12px 26px;border-radius:6px;text-decoration:none;font-weight:bold">View Booking</a></p>`
    ),
  });
}

async function sendThankYouEmail(guest, feedback = {}) {
  const overall = feedback.ratings?.overall ?? feedback.overall;
  return sendEmail({
    to: guest.email,
    subject: 'Thank you for your feedback',
    text: `Thank you for your feedback${overall != null ? ` (rated ${overall}/5)` : ''}. We appreciate you staying with LuxuryStay.`,
    html: emailLayout(
      'Thank you for your feedback',
      `<p>Hello ${guest.firstName},</p>
       <p>Thank you for sharing your experience with us${overall != null ? ` — you rated your stay <strong>${overall}/5</strong>` : ''}. Your feedback helps us improve LuxuryStay Hospitality.</p>
       <p>We hope to welcome you back soon.</p>`
    ),
  });
}

async function sendFeedbackReplyEmail(guest, feedback = {}, staffUser = {}) {
  const portalUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/guest/feedback`;
  const overall = feedback.ratings?.overall ?? feedback.overall;
  const replyText = feedback.staffReply?.text || '';
  const staffName =
    staffUser && (staffUser.firstName || staffUser.lastName)
      ? `${staffUser.firstName || ''} ${staffUser.lastName || ''}`.trim()
      : 'LuxuryStay Management';
  return sendEmail({
    to: guest.email,
    subject: 'Re: Your feedback at LuxuryStay',
    text: `Hello ${guest.firstName || 'Guest'},\n\nThank you for your feedback${overall != null ? ` (${overall}/5)` : ''}.\n\nReply from ${staffName}:\n${replyText}\n\nView in Guest Portal: ${portalUrl}`,
    html: emailLayout(
      'Reply to your feedback',
      `<p>Hello ${guest.firstName || 'Guest'},</p>
       <p>Our team has responded to your feedback at LuxuryStay Hospitality.</p>
       <div style="background:#fff;border:1px solid #ebe6dd;border-radius:8px;padding:14px;margin:14px 0;font-size:13px;color:#555">
         ${overall != null ? `<p style="margin:0 0 6px"><strong>Your rating:</strong> ${overall}/5 ★</p>` : ''}
         ${feedback.comment ? `<p style="margin:0"><strong>Your comment:</strong> “${feedback.comment}”</p>` : ''}
       </div>
       <div style="background:#f5efe4;border-left:4px solid #978667;border-radius:6px;padding:14px;margin:14px 0">
         <p style="margin:0 0 6px;font-size:12px;color:#7a6a4a;font-weight:bold">${staffName} replied:</p>
         <p style="margin:0;color:#24262d">${replyText}</p>
       </div>
       <p style="text-align:center;margin:20px 0"><a href="${portalUrl}" style="background:#978667;color:#fff;padding:12px 26px;border-radius:6px;text-decoration:none;font-weight:bold">View in Guest Portal</a></p>`
    ),
  });
}

async function sendLowRatingAlertEmail(managerEmail, feedback = {}, guestName = '') {
  const overall = feedback.ratings?.overall ?? feedback.overall;
  return sendEmail({
    to: managerEmail,
    subject: `LuxuryStay low rating alert (${overall}/5)`,
    text: `A guest rated their stay ${overall}/5. ${feedback.comment || ''}`.trim(),
    html: emailLayout(
      'Low rating alert',
      `<p>A guest has submitted low-rated feedback.</p>
       <p>Guest: <strong>${guestName || 'Guest'}</strong><br/>Overall rating: <strong>${overall}/5</strong></p>
       ${feedback.comment ? `<p>Comment: <em>“${feedback.comment}”</em></p>` : ''}
       <p>Please follow up with the guest promptly.</p>`
    ),
  });
}

async function sendStaffAccountCreated(user, tempPassword) {
  return sendEmail({
    to: user.email,
    subject: 'Your LuxuryStay staff account',
    text: `A LuxuryStay staff account was created for you. Temporary password: ${tempPassword}. Please change it after first login.`,
    html: emailLayout(
      'Your staff account is ready',
      `<p>Hello ${user.firstName},</p>
       <p>A LuxuryStay staff account (${user.staffRole || ''}) has been created for you.</p>
       <p>Email: <strong>${user.email}</strong><br/>Temporary password: <strong>${tempPassword}</strong></p>
       <p>Please change your password after your first login.</p>`
    ),
  });
}

async function sendMembershipUpgradeEmail(user, tier, payment) {
  const tierAccent = tier === 'platinum' ? '#8a8f99' : '#c9a96a';
  const bonus = tier === 'platinum' ? 5000 : 2000;
  return sendEmail({
    to: user.email,
    subject: `Welcome to ${tier} Membership!`,
    text: `Congratulations, ${user.firstName}! You've upgraded to ${tier} membership ($${payment.amount} ${payment.currency}). ${bonus} bonus reward points added. This is a demo payment — no real charge was made.`,
    html: emailLayout(
      `Congratulations, ${user.firstName}!`,
      `<p style="text-align:center;margin:0 0 14px"><span style="display:inline-block;background:${tierAccent};color:#24262d;padding:8px 24px;border-radius:20px;font-weight:700;text-transform:uppercase;letter-spacing:2px;font-size:14px">${tier} Member</span></p>
       <p>You've successfully upgraded to <strong>${tier}</strong> membership. Enjoy exclusive benefits, priority booking, and ${bonus} bonus reward points.</p>
       <div style="background:#fff;border:1px solid #ebe6dd;border-radius:8px;padding:16px;margin:16px 0;font-size:13px;color:#555">
         <h3 style="margin:0 0 10px;color:#24262d;font-size:14px">Payment Confirmation</h3>
         <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span>Amount:</span><strong>$${Number(payment.amount).toFixed(2)} ${payment.currency || 'USD'}</strong></div>
         <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span>Method:</span><strong>${payment.method} •••• ${payment.cardLast4 || '4242'}</strong></div>
         <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span>Transaction ID:</span><strong>${payment.transactionId}</strong></div>
         <div style="display:flex;justify-content:space-between"><span>Date:</span><strong>${new Date(payment.paidAt).toLocaleDateString()}</strong></div>
       </div>
       <p style="color:#8a8f99;font-size:12px">This is a demo payment — no real charge was made.</p>`
    ),
  });
}

module.exports = {
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  sendBookingConfirmation,
  sendCheckInConfirmation,
  sendCancellationEmail,
  sendThankYouEmail,
  sendFeedbackReplyEmail,
  sendLowRatingAlertEmail,
  sendInvoiceEmail,
  sendCheckInReminderEmail,
  sendCheckOutReminderEmail,
  sendMembershipUpgradeEmail,
  sendStaffAccountCreated,
  isEmailConfigured,
  getTransporter,
};
