const cron = require('node-cron');
const Reservation = require('../models/Reservation');
const { logger } = require('../config/logger');
const { sendCheckInReminderEmail, sendCheckOutReminderEmail } = require('../services/emailService');

const HOUR_MS = 60 * 60 * 1000;

async function runBookingReminders(now = new Date()) {
  let checkInsSent = 0;
  let checkOutsSent = 0;
  const until = new Date(now.getTime() + 24 * HOUR_MS);

  const upcoming = await Reservation.find({
    status: 'confirmed',
    checkIn: { $gte: now, $lte: until },
    checkInReminderSent: { $ne: true },
  }).populate('guest', 'firstName lastName email').populate('room', 'roomNumber');

  for (const reservation of upcoming) {
    if (!reservation.guest || !reservation.guest.email) continue;
    try {
      await sendCheckInReminderEmail(reservation.guest, reservation);
      reservation.checkInReminderSent = true;
      await reservation.save();
      checkInsSent++;
      logger.info(`Check-in reminder sent for ${reservation.bookingId} to ${reservation.guest.email}`);
    } catch (err) {
      logger.warn(`Check-in reminder failed for ${reservation.bookingId}: ${err.message}`);
    }
  }

  const departing = await Reservation.find({
    status: 'checked_in',
    checkOut: { $gte: now, $lte: until },
    checkOutReminderSent: { $ne: true },
  }).populate('guest', 'firstName lastName email').populate('room', 'roomNumber');

  for (const reservation of departing) {
    if (!reservation.guest || !reservation.guest.email) continue;
    try {
      await sendCheckOutReminderEmail(reservation.guest, reservation);
      reservation.checkOutReminderSent = true;
      await reservation.save();
      checkOutsSent++;
      logger.info(`Check-out reminder sent for ${reservation.bookingId} to ${reservation.guest.email}`);
    } catch (err) {
      logger.warn(`Check-out reminder failed for ${reservation.bookingId}: ${err.message}`);
    }
  }

  return { checkInsSent, checkOutsSent };
}

function startBookingReminderCron() {
  cron.schedule('0 * * * *', async () => {
    try {
      await runBookingReminders();
    } catch (err) {
      logger.error(`Booking reminders failed: ${err.message}`);
    }
  });
  logger.info('Booking reminders cron scheduled (hourly)');
}

module.exports = { runBookingReminders, startBookingReminderCron };
