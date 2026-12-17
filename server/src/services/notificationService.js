const Notification = require('../models/Notification');
const { logger } = require('../config/logger');
const socketService = require('./socketService');

const ROLE_NAMES = ['admin', 'manager', 'receptionist', 'housekeeping', 'maintenance', 'guest', 'staff'];

function resolveTarget(target, opts = {}) {
  if (opts.recipientRole) return { recipientRole: opts.recipientRole };
  if (target && typeof target === 'object') {
    if (target.role) return { recipientRole: target.role };
    if (target.userId) return { recipient: target.userId };
    if (target._id) return { recipient: target._id };
  }
  if (typeof target === 'string' && ROLE_NAMES.includes(target)) {
    return { recipientRole: target };
  }
  return { recipient: target };
}

async function notify(target, { type, title, message = '', link = '', recipientRole } = {}) {
  try {
    const resolved = resolveTarget(target, { recipientRole });
    const notification = await Notification.create({
      recipient: resolved.recipient || null,
      recipientRole: resolved.recipientRole || null,
      type,
      title,
      message,
      link,
    });

    const payload = {
      _id: String(notification._id),
      recipient: notification.recipient ? String(notification.recipient) : null,
      recipientRole: notification.recipientRole,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      link: notification.link,
      createdAt: notification.createdAt,
    };

    try {
      const ioServer = socketService.getIO();
      if (resolved.recipient) {
        ioServer.to(`user:${resolved.recipient}`).emit('notification:new', payload);
      } else if (resolved.recipientRole) {
        ioServer.to(`role:${resolved.recipientRole}`).emit('notification:new', payload);
      }
    } catch (err) {
      // Socket.IO not initialized (tests/scripts) — persistence is the source of truth.
    }

    return notification;
  } catch (err) {
    logger.error(`notify() failed: ${err.message}`);
    return null;
  }
}

module.exports = { notify, resolveTarget };
