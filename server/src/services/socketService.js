const { Server } = require('socket.io');
const { logger } = require('../config/logger');

let io;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  if (process.env.REDIS_URL) {
    try {
      const { createAdapter } = require('@socket.io/redis-adapter');
      const { createClient } = require('redis');
      const pubClient = createClient({ url: process.env.REDIS_URL });
      const subClient = pubClient.duplicate();
      Promise.all([pubClient.connect(), subClient.connect()])
        .then(() => io.adapter(createAdapter(pubClient, subClient)))
        .catch((err) => logger.warn(`Redis adapter unavailable, using in-memory adapter: ${err.message}`));
    } catch (err) {
      logger.warn(`Redis adapter not installed, using in-memory adapter: ${err.message}`);
    }
  }

  io.on('connection', (socket) => {
    const userId = socket.handshake.auth?.userId || socket.handshake.query?.userId;
    if (userId) socket.join(`user:${userId}`);
    const staffRole = socket.handshake.auth?.staffRole || socket.handshake.query?.staffRole;
    if (staffRole === 'housekeeping') socket.join('housekeeping');
    if (staffRole === 'maintenance') socket.join('maintenance');
    if (staffRole) socket.join('staff');
    const role = socket.handshake.auth?.role || socket.handshake.query?.role;
    if (role) socket.join(`role:${role}`);
    if (staffRole) socket.join(`role:${staffRole}`);
    socket.on('disconnect', () => {});
  });

  logger.info('Socket.IO initialized');
  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO has not been initialized');
  return io;
}

function emitToUser(userId, event, payload) {
  if (!io) return false;
  io.to(`user:${userId}`).emit(event, payload);
  return true;
}

function emitRoomStatusChanged(payload) {
  if (!io) return false;
  io.emit('room:statusChanged', payload);
  return true;
}

function emitReservationEvent(event, payload) {
  if (!io) return false;
  io.emit(event, payload);
  if (event === 'reservation:checkedIn') {
    io.to('housekeeping').emit(event, payload);
    io.to('housekeeping').emit('housekeeping:task', { type: 'cleaning', ...payload });
  }
  return true;
}

function emitToHousekeeping(event, payload) {
  if (!io) return false;
  io.to('housekeeping').emit(event, payload);
  return true;
}

function emitToRole(role, event, payload) {
  if (!io) return false;
  io.to(`role:${role}`).emit(event, payload);
  return true;
}

function emitToMaintenance(event, payload) {
  if (!io) return false;
  io.to('maintenance').emit(event, payload);
  return true;
}

function emitEvent(event, payload) {
  if (!io) return false;
  io.emit(event, payload);
  return true;
}

module.exports = { initSocket, getIO, emitToUser, emitRoomStatusChanged, emitReservationEvent, emitToHousekeeping, emitToMaintenance, emitToRole, emitEvent };
