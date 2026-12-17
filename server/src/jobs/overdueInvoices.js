const cron = require('node-cron');
const Invoice = require('../models/Invoice');
const { logger } = require('../config/logger');

async function runOverdueInvoiceSweep() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const result = await Invoice.updateMany(
    { status: 'issued', dueAt: { $lt: startOfToday } },
    { $set: { status: 'overdue' } }
  );
  if (result.modifiedCount) {
    logger.info(`Overdue sweep: marked ${result.modifiedCount} invoice(s) overdue`);
  }
  return result.modifiedCount;
}

function startOverdueCron() {
  cron.schedule('0 0 * * *', async () => {
    try {
      await runOverdueInvoiceSweep();
    } catch (err) {
      logger.error(`Overdue invoice sweep failed: ${err.message}`);
    }
  });
  logger.info('Overdue invoice cron scheduled (midnight)');
}

module.exports = { runOverdueInvoiceSweep, startOverdueCron };
