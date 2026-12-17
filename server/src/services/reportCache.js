const NodeCache = require('node-cache');
const { emitEvent } = require('./socketService');
const { logger } = require('../config/logger');

const reportCache = new NodeCache({ stdTTL: 60, checkperiod: 30 });

async function getOrSet(key, producer) {
  const cached = reportCache.get(key);
  if (cached !== undefined) return cached;
  const value = await producer();
  reportCache.set(key, value);
  return value;
}

function invalidateReportCache() {
  const keys = reportCache.keys().filter((k) => k.startsWith('reports:'));
  if (keys.length) reportCache.del(keys);
}

function emitDashboardUpdate(payload = {}) {
  invalidateReportCache();
  return emitEvent('dashboard:update', { ...payload, at: new Date().toISOString() });
}

function notifyDashboard(reason) {
  try {
    emitDashboardUpdate({ reason });
  } catch (err) {
    logger.warn(`dashboard:update emit failed: ${err.message}`);
  }
}

module.exports = { reportCache, getOrSet, invalidateReportCache, emitDashboardUpdate, notifyDashboard };
