const mongoose = require('mongoose');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Room = require('../models/Room');
const User = require('../models/User');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { emitEvent, emitToMaintenance, emitToUser } = require('../services/socketService');
const { notify } = require('../services/notificationService');
const { notifyDashboard } = require('../services/reportCache');
const { findBestStaffMember } = require('../services/autoAssignService');

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit };
}

function applyPopulates(query) {
  return query
    .populate('room', 'roomNumber floor status')
    .populate('reportedBy', 'firstName lastName role staffRole')
    .populate('assignedTo', 'firstName lastName staffRole');
}

async function assertMaintenanceStaff(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, 'Assignee not found');
  if (user.role !== 'staff' || user.staffRole !== 'maintenance') {
    throw new ApiError(400, 'Only maintenance staff can be assigned to maintenance requests');
  }
  return user;
}

function assertCanWork(req, requestDoc) {
  if (req.user.role === 'admin') return;
  if (req.user.staffRole !== 'maintenance') {
    throw new ApiError(403, 'Only maintenance staff can perform this action');
  }
  if (requestDoc.assignedTo && String(requestDoc.assignedTo) !== String(req.user.id)) {
    throw new ApiError(403, 'Only the assigned maintenance technician can perform this action');
  }
}

const listRequests = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.area) filter.area = req.query.area;
  if (req.query.room) filter.room = req.query.room;
  if (req.query.assignedTo) filter.assignedTo = req.query.assignedTo;

  const [requests, total] = await Promise.all([
    applyPopulates(MaintenanceRequest.find(filter)).sort('-reportedAt').skip((page - 1) * limit).limit(limit),
    MaintenanceRequest.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success({ requests, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, 'Maintenance requests retrieved')
  );
});

const requestStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [rows] = await Promise.all([
    MaintenanceRequest.aggregate([
      {
        $facet: {
          counts: [
            {
              $group: {
                _id: '$status',
                count: { $sum: 1 },
              },
            },
          ],
          resolvedMTD: [
            { $match: { status: 'resolved', resolvedAt: { $gte: monthStart } } },
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                avgMinutes: { $avg: '$resolutionTimeMinutes' },
              },
            },
          ],
        },
      },
    ]),
  ]);

  const facet = rows[0] || { counts: [], resolvedMTD: [] };
  const byStatus = {};
  (facet.counts || []).forEach((r) => { byStatus[r._id] = r.count; });
  const resolved = (facet.resolvedMTD || [])[0] || {};
  const avgResolutionHours =
    resolved.avgMinutes != null ? Math.round((resolved.avgMinutes / 60) * 100) / 100 : 0;

  return res.status(200).json(
    ApiResponse.success(
      {
        open: byStatus.open || 0,
        inProgress: byStatus.in_progress || 0,
        resolvedMTD: resolved.count || 0,
        avgResolutionHours,
      },
      'Maintenance stats retrieved'
    )
  );
});

const createRequest = asyncHandler(async (req, res) => {
  const roomId = req.body.room || req.body.roomId;
  if (!roomId || !mongoose.Types.ObjectId.isValid(roomId)) throw new ApiError(400, 'A valid room is required');
  const room = await Room.findById(roomId);
  if (!room) throw new ApiError(404, 'Room not found');

  const requestDoc = await MaintenanceRequest.create({
    room: room._id,
    area: req.body.area || 'room',
    issue: req.body.issue,
    category: req.body.category || 'other',
    priority: req.body.priority || 'medium',
    status: 'open',
    reportedBy: req.user.id,
  });

  // Smart auto-assignment: least-busy on-duty maintenance technician.
  if (!requestDoc.assignedTo) {
    const bestId = await findBestStaffMember('maintenance', 'MaintenanceRequest');
    if (bestId) {
      requestDoc.assignedTo = bestId;
      await requestDoc.save();
      await notify(String(bestId), {
        type: 'maintenance',
        title: `New maintenance request auto-assigned — room ${room.roomNumber}`,
        message: requestDoc.issue,
        link: '/dashboard/maintenance',
      });
      emitToUser(String(bestId), 'maintenance:requestAssigned', {
        requestId: String(requestDoc._id),
        requestNumber: requestDoc.requestNumber,
        roomNumber: room.roomNumber,
        issue: requestDoc.issue,
      });
    }
  }

  const populated = await applyPopulates(MaintenanceRequest.findById(requestDoc._id));

  emitEvent('maintenance:requestCreated', {
    requestId: String(requestDoc._id),
    requestNumber: requestDoc.requestNumber,
    roomNumber: room.roomNumber,
    issue: requestDoc.issue,
    priority: requestDoc.priority,
  });
  emitToMaintenance('maintenance:requestCreated', {
    requestId: String(requestDoc._id),
    roomNumber: room.roomNumber,
    issue: requestDoc.issue,
    priority: requestDoc.priority,
  });

  if (requestDoc.priority === 'urgent') {
    await notify('maintenance', {
      type: 'maintenance',
      title: `Urgent maintenance — room ${room.roomNumber}`,
      message: requestDoc.issue,
      link: '/dashboard/maintenance',
    });
  }
  notifyDashboard('maintenance:created');

  return res.status(201).json(ApiResponse.success({ request: populated }, 'Maintenance request created', 201));
});

const assignRequest = asyncHandler(async (req, res) => {
  const requestDoc = await MaintenanceRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Maintenance request not found');
  if (requestDoc.status === 'resolved') throw new ApiError(400, 'A resolved request cannot be reassigned');

  const assignee = await assertMaintenanceStaff(req.body.assignedTo);
  requestDoc.assignedTo = assignee._id;
  await requestDoc.save();

  const populated = await applyPopulates(MaintenanceRequest.findById(requestDoc._id));
  await notify(String(assignee._id), {
    type: 'maintenance',
    title: `Maintenance assigned — ${requestDoc.requestNumber}`,
    message: `${requestDoc.issue} (room ${populated.room?.roomNumber || ''})`,
    link: '/dashboard/maintenance',
  });
  notifyDashboard('maintenance:assigned');

  return res.status(200).json(ApiResponse.success({ request: populated }, 'Maintenance request assigned'));
});

const startRequest = asyncHandler(async (req, res) => {
  const requestDoc = await MaintenanceRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Maintenance request not found');
  assertCanWork(req, requestDoc);
  if (!['open', 'unresolved'].includes(requestDoc.status)) {
    throw new ApiError(400, `Cannot start a request with status ${requestDoc.status}`);
  }

  requestDoc.status = 'in_progress';
  await requestDoc.save();

  const populated = await applyPopulates(MaintenanceRequest.findById(requestDoc._id));
  notifyDashboard('maintenance:started');
  return res.status(200).json(ApiResponse.success({ request: populated }, 'Maintenance request started'));
});

const resolveRequest = asyncHandler(async (req, res) => {
  const requestDoc = await MaintenanceRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Maintenance request not found');
  assertCanWork(req, requestDoc);
  if (requestDoc.status === 'resolved') throw new ApiError(400, 'Request is already resolved');

  if (req.body.resolutionNotes !== undefined) requestDoc.resolutionNotes = req.body.resolutionNotes;
  requestDoc.status = 'resolved';
  await requestDoc.save();

  emitEvent('maintenance:requestResolved', {
    requestId: String(requestDoc._id),
    requestNumber: requestDoc.requestNumber,
    resolutionTimeMinutes: requestDoc.resolutionTimeMinutes,
  });

  if (requestDoc.reportedBy) {
    await notify(String(requestDoc.reportedBy), {
      type: 'maintenance',
      title: `Maintenance resolved — ${requestDoc.requestNumber}`,
      message: requestDoc.resolutionNotes || requestDoc.issue,
      link: '/dashboard/maintenance',
    });
  }
  notifyDashboard('maintenance:resolved');

  const populated = await applyPopulates(MaintenanceRequest.findById(requestDoc._id));
  return res.status(200).json(ApiResponse.success({ request: populated }, 'Maintenance request resolved'));
});

module.exports = {
  listRequests,
  requestStats,
  createRequest,
  assignRequest,
  startRequest,
  resolveRequest,
};
