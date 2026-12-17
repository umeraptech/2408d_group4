const cron = require('node-cron');
const Reservation = require('../models/Reservation');
const Room = require('../models/Room');
const Forecast = require('../models/Forecast');
const { logger } = require('../config/logger');

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function startOfDay(d = new Date()) {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  return date;
}

function dateKey(d) {
  const date = startOfDay(d);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const SERVER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

async function occupancyForDay(dayStart, totalRooms) {
  if (!totalRooms) return 0;
  const end = new Date(dayStart);
  end.setHours(23, 59, 59, 999);
  const count = await Reservation.countDocuments({
    status: { $nin: ['cancelled', 'no_show'] },
    checkIn: { $lt: end },
    checkOut: { $gt: dayStart },
  });
  return (count / totalRooms) * 100;
}

/**
 * Simple moving-average forecast: for each of the next 7 days, average the
 * booking counts and occupancy rates from the same weekday over the last
 * 4 weeks (requires 35 days of history to cover weekday -28).
 */
async function generateForecast() {
  const today = startOfDay();
  const historyStart = new Date(today.getTime() - 35 * 24 * 60 * 60 * 1000);
  const totalRooms = await Room.countDocuments({ isActive: true });

  const bookingRows = await Reservation.aggregate([
    { $match: { createdAt: { $gte: historyStart } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: SERVER_TZ } },
        count: { $sum: 1 },
      },
    },
  ]);
  const bookingsByDate = {};
  bookingRows.forEach((r) => { bookingsByDate[r._id] = r.count; });

  const historyDays = [];
  for (let i = 35; i >= 1; i -= 1) {
    historyDays.push(new Date(today.getTime() - i * 24 * 60 * 60 * 1000));
  }
  const occupancyRates = await Promise.all(historyDays.map((d) => occupancyForDay(d, totalRooms)));
  const occupancyByDate = {};
  historyDays.forEach((d, idx) => { occupancyByDate[dateKey(d)] = occupancyRates[idx]; });

  const forecasts = [];
  for (let i = 1; i <= 7; i += 1) {
    const target = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
    const bookingSamples = [];
    const occupancySamples = [];
    for (let w = 1; w <= 4; w += 1) {
      const sampleDay = new Date(target.getTime() - w * 7 * 24 * 60 * 60 * 1000);
      const key = dateKey(sampleDay);
      if (bookingsByDate[key] !== undefined || sampleDay >= historyStart) {
        bookingSamples.push(bookingsByDate[key] || 0);
      }
      if (occupancyByDate[key] !== undefined) occupancySamples.push(occupancyByDate[key]);
    }
    const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

    const doc = await Forecast.findOneAndUpdate(
      { date: startOfDay(target) },
      {
        $set: {
          predictedBookings: round2(avg(bookingSamples)),
          predictedOccupancy: round2(avg(occupancySamples)),
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    forecasts.push(doc);
  }

  return forecasts;
}

function startForecastCron() {
  const job = cron.schedule('0 2 * * *', async () => {
    try {
      const forecasts = await generateForecast();
      logger.info(`Demand forecast regenerated: ${forecasts.length} day(s)`);
    } catch (err) {
      logger.error(`Forecast generation failed: ${err.message}`);
    }
  });
  logger.info('Forecast cron scheduled (daily 02:00)');
  return job;
}

module.exports = { generateForecast, startForecastCron };
