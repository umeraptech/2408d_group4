const mongoose = require('mongoose');
const ServiceRequest = require('../models/ServiceRequest');
const Reservation = require('../models/Reservation');
const Room = require('../models/Room');
const User = require('../models/User');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { emitEvent, emitToRole, emitToUser } = require('../services/socketService');
const { notify } = require('../services/notificationService');
const { findBestForServiceRequest } = require('../services/autoAssignService');

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit };
}

function endOfDay(d) {
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end;
}

function applyPopulates(query) {
  return query.populate('guest', 'firstName lastName').populate('room', 'roomNumber floor').populate('assignedTo', 'firstName lastName staffRole');
}

const listServiceRequests = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.serviceType) filter.serviceType = req.query.serviceType;
  if (req.query.from || req.query.to) {
    filter.requestedFor = {};
    if (req.query.from) filter.requestedFor.$gte = new Date(req.query.from);
    if (req.query.to) filter.requestedFor.$lte = endOfDay(new Date(req.query.to));
  }

  const [serviceRequests, total] = await Promise.all([
    applyPopulates(ServiceRequest.find(filter)).sort('-requestedAt').skip((page - 1) * limit).limit(limit),
    ServiceRequest.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { serviceRequests, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Service requests retrieved'
    )
  );
});

const myServiceRequests = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = { guest: req.user.id };
  if (req.query.status) filter.status = req.query.status;

  const [serviceRequests, total] = await Promise.all([
    applyPopulates(ServiceRequest.find(filter)).sort('-requestedAt').skip((page - 1) * limit).limit(limit),
    ServiceRequest.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { serviceRequests, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Your service requests retrieved'
    )
  );
});

const createServiceRequest = asyncHandler(async (req, res) => {
  const { reservationId, roomId, serviceType, details, requestedFor } = req.body;

  let roomIdResolved = roomId || null;
  let reservation = null;

  if (reservationId) {
    if (!mongoose.Types.ObjectId.isValid(reservationId)) throw new ApiError(400, 'Invalid reservationId');
    reservation = await Reservation.findById(reservationId);
    if (!reservation) throw new ApiError(404, 'Reservation not found');
    if (String(reservation.guest) !== String(req.user.id)) {
      throw new ApiError(403, 'This reservation does not belong to you');
    }
    if (!roomIdResolved) roomIdResolved = reservation.room;
  }

  if (!roomIdResolved) {
    throw new ApiError(400, 'roomId (or reservationId) is required');
  }
  if (!mongoose.Types.ObjectId.isValid(roomIdResolved)) throw new ApiError(400, 'Invalid roomId');
  const room = await Room.findById(roomIdResolved);
  if (!room) throw new ApiError(404, 'Room not found');

  const requestDoc = await ServiceRequest.create({
    guest: req.user.id,
    reservation: reservation ? reservation._id : null,
    room: room._id,
    serviceType,
    details: details || '',
    requestedFor: requestedFor ? new Date(requestedFor) : new Date(),
  });

  // Smart auto-assignment by service type (room_service → housekeeping, etc.).
  const bestStaffId = await findBestForServiceRequest(serviceType);
  if (bestStaffId) {
    requestDoc.assignedTo = bestStaffId;
    await requestDoc.save();
    await notify(String(bestStaffId), {
      type: 'system',
      title: 'New service request auto-assigned',
      message: `${serviceType} requested for room ${room.roomNumber}`,
      link: '/dashboard/service-requests',
    });
    emitToUser(String(bestStaffId), 'serviceRequest:assigned', {
      serviceRequestId: String(requestDoc._id),
      roomNumber: room.roomNumber,
      serviceType,
    });
  }

  const populated = await applyPopulates(ServiceRequest.findById(requestDoc._id));

  const guestUser = await User.findById(req.user.id);
  const newPayload = {
    serviceRequestId: String(requestDoc._id),
    guestName: guestUser ? `${guestUser.firstName} ${guestUser.lastName}`.trim() : 'Guest',
    roomNumber: room.roomNumber,
    serviceType,
  };
  emitToRole('staff', 'serviceRequest:new', newPayload);
  emitToRole('admin', 'serviceRequest:new', newPayload);

  await notify('receptionist', {
    type: 'system',
    title: 'New service request',
    message: `${serviceType} requested for room ${room.roomNumber}`,
    link: '/dashboard/service-requests',
  });

  return res.status(201).json(ApiResponse.success({ serviceRequest: populated }, 'Service request created', 201));
});

const updateServiceRequestStatus = asyncHandler(async (req, res) => {
  const requestDoc = await ServiceRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Service request not found');

  requestDoc.status = req.body.status;
  if (req.body.status === 'completed') requestDoc.completedAt = new Date();
  await requestDoc.save();

  const populated = await applyPopulates(ServiceRequest.findById(requestDoc._id));
  emitEvent('serviceRequest:updated', {
    serviceRequestId: String(requestDoc._id),
    status: requestDoc.status,
  });

  return res.status(200).json(ApiResponse.success({ serviceRequest: populated }, 'Service request updated'));
});

const assignServiceRequest = asyncHandler(async (req, res) => {
  const requestDoc = await ServiceRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Service request not found');

  const assignee = await User.findById(req.body.assignedTo);
  if (!assignee) throw new ApiError(404, 'Assignee not found');
  if (assignee.role !== 'staff') throw new ApiError(400, 'Only staff accounts can be assigned to service requests');

  requestDoc.assignedTo = assignee._id;
  if (requestDoc.status === 'requested') requestDoc.status = 'confirmed';
  await requestDoc.save();

  const populated = await applyPopulates(ServiceRequest.findById(requestDoc._id));
  return res.status(200).json(ApiResponse.success({ serviceRequest: populated }, 'Service request assigned'));
});

module.exports = {
  listServiceRequests,
  myServiceRequests,
  createServiceRequest,
  updateServiceRequestStatus,
  assignServiceRequest,
};
