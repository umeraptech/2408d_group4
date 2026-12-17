const express = require('express');
const mongoose = require('mongoose');
const ApiResponse = require('../utils/ApiResponse');

const router = express.Router();

const DB_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

/**
 * @swagger
 * /api/health:
 *   get:
 *     summary: Health check
 *     responses:
 *       200:
 *         description: Server is up
 */
router.get('/', (req, res) => {
  res.status(200).json(
    ApiResponse.success(
      {
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        env: process.env.NODE_ENV || 'development',
        db: DB_STATES[mongoose.connection.readyState] || 'unknown',
        cronJobs: {
          backup: 'daily 03:00',
          forecast: 'daily 02:00',
          overdueInvoices: 'daily 00:00',
          bookingReminders: 'hourly',
        },
      },
      'OK'
    )
  );
});

/**
 * @swagger
 * /api/health/ready:
 *   get:
 *     summary: Readiness check (pings the database)
 *     responses:
 *       200:
 *         description: Database reachable
 *       503:
 *         description: Database unavailable
 */
router.get('/ready', async (req, res) => {
  try {
    await mongoose.connection.db.admin().ping();
    return res.status(200).json(
      ApiResponse.success(
        { status: 'ready', db: 'connected', timestamp: new Date().toISOString() },
        'Ready'
      )
    );
  } catch (err) {
    return res.status(503).json(
      ApiResponse.error('Database unavailable', 503)
    );
  }
});

module.exports = router;
