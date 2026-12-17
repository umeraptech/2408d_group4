require('dotenv').config();

const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { logger } = require('./src/config/logger');
const { initSocket } = require('./src/services/socketService');
const { startOverdueCron } = require('./src/jobs/overdueInvoices');
const { startBackupCron } = require('./src/services/backupService');
const { startForecastCron } = require('./src/services/forecastService');
const { startBookingReminderCron } = require('./src/jobs/bookingReminders');

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  await connectDB();
  const server = http.createServer(app);
  initSocket(server);
  startOverdueCron();
  startBackupCron();
  startForecastCron();
  startBookingReminderCron();
  logger.info('Scheduled jobs started: bookingReminders (hourly), backup (03:00), forecast (02:00), overdue (00:00)');
  server.listen(PORT, () => {
    logger.info(`Server on :${PORT}`);
  });
}

start().catch((err) => {
  logger.error(`Failed to start server: ${err.message}`);
  process.exit(1);
});

module.exports = start;
