const mongoose = require('mongoose');
const HousekeepingTask = require('../models/HousekeepingTask');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Room = require('../models/Room');
const User = require('../models/User');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');
const { emitEvent, emitToHousekeeping, emitToUser } = require('../services/socketService');
const { notify } = require('../services/notificationService');
const { notifyDashboard } = require('../services/reportCache');
const { findBestStaffMember } = require('../services/autoAssignService');

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit };
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(d) {
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end;
}

function applyPopulates(query) {
  return query
    .populate('room', 'roomNumber floor status')
    .populate('assignedTo', 'firstName lastName staffRole')
    .populate('createdBy', 'firstName lastName');
}

async function assertHousekeeper(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, 'Assignee not found');
  if (user.role !== 'staff' || user.staffRole !== 'housekeeping') {
    throw new ApiError(400, 'Only housekeeping staff can be assigned to cleaning tasks');
  }
  return user;
}

function assertCanWorkTask(req, task) {
  if (req.user.role === 'admin') return;
  if (task.assignedTo && String(task.assignedTo) === String(req.user.id)) return;
  throw new ApiError(403, 'Only the assigned housekeeper can perform this action on this task');
}

async function emitTaskAssigned(task) {
  const room = task.room && typeof task.room === 'object' ? task.room : await Room.findById(task.room);
  const payload = {
    taskId: String(task._id),
    roomNumber: room ? room.roomNumber : undefined,
    assignedTo: task.assignedTo ? String(task.assignedTo) : null,
    priority: task.priority,
  };
  emitToHousekeeping('housekeeping:taskAssigned', payload);
  if (task.assignedTo) emitToUser(String(task.assignedTo), 'housekeeping:taskAssigned', payload);
  return payload;
}

const listTasks = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.assignedTo) filter.assignedTo = req.query.assignedTo;
  if (req.query.room) filter.room = req.query.room;
  if (req.query.taskType) filter.taskType = req.query.taskType;

  const [tasks, total] = await Promise.all([
    applyPopulates(HousekeepingTask.find(filter)).sort('-createdAt').skip((page - 1) * limit).limit(limit),
    HousekeepingTask.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success({ tasks, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, 'Housekeeping tasks retrieved')
  );
});

const myTasks = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const filter = { assignedTo: req.user.id };
  if (req.query.status) filter.status = req.query.status;

  const [tasks, total] = await Promise.all([
    applyPopulates(HousekeepingTask.find(filter)).sort('-createdAt').skip((page - 1) * limit).limit(limit),
    HousekeepingTask.countDocuments(filter),
  ]);

  return res.status(200).json(
    ApiResponse.success({ tasks, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, 'My housekeeping tasks retrieved')
  );
});

const taskStats = asyncHandler(async (req, res) => {
  const start = startOfToday();
  const end = endOfDay(start);

  const [pending, inProgress, completedRows] = await Promise.all([
    HousekeepingTask.countDocuments({ createdAt: { $gte: start, $lte: end }, status: { $in: ['pending', 'assigned'] } }),
    HousekeepingTask.countDocuments({ createdAt: { $gte: start, $lte: end }, status: 'in_progress' }),
    HousekeepingTask.aggregate([
      { $match: { completedAt: { $gte: start, $lte: end }, status: 'completed' } },
      { $group: { _id: null, count: { $sum: 1 }, avgDuration: { $avg: '$durationMinutes' } } },
    ]),
  ]);

  const completed = completedRows[0]?.count || 0;
  const avgTime = completedRows[0]?.avgDuration != null ? Math.round(completedRows[0].avgDuration * 100) / 100 : 0;

  return res.status(200).json(
    ApiResponse.success({ pending, inProgress, completed, avgTime }, 'Housekeeping stats retrieved')
  );
});

const teamWorkload = asyncHandler(async (req, res) => {
  const rows = await HousekeepingTask.aggregate([
    { $match: { assignedTo: { $ne: null } } },
    {
      $group: {
        _id: '$assignedTo',
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        pending: {
          $sum: { $cond: [{ $in: ['$status', ['pending', 'assigned', 'in_progress']] }, 1, 0] },
        },
      },
    },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        assignedTo: '$_id',
        name: { $concat: [{ $ifNull: ['$user.firstName', ''] }, ' ', { $ifNull: ['$user.lastName', ''] }] },
        total: 1,
        completed: 1,
        pending: 1,
      },
    },
    { $sort: { total: -1 } },
  ]);

  return res.status(200).json(ApiResponse.success({ workload: rows }, 'Team workload retrieved'));
});

const createTask = asyncHandler(async (req, res) => {
  const roomId = req.body.room || req.body.roomId;
  if (!roomId || !mongoose.Types.ObjectId.isValid(roomId)) throw new ApiError(400, 'A valid room is required');
  const room = await Room.findById(roomId);
  if (!room) throw new ApiError(404, 'Room not found');

  let assignedTo = null;
  if (req.body.assignedTo) {
    const assignee = await assertHousekeeper(req.body.assignedTo);
    assignedTo = assignee._id;
  }

  const task = await HousekeepingTask.create({
    taskType: req.body.taskType,
    room: room._id,
    assignedTo,
    priority: req.body.priority || 'medium',
    status: assignedTo ? 'assigned' : 'pending',
    notes: req.body.notes || '',
    createdBy: req.user.id,
  });

  // Smart auto-assignment: least-busy on-duty housekeeper when none specified.
  if (!task.assignedTo) {
    const bestId = await findBestStaffMember('housekeeping', 'HousekeepingTask');
    if (bestId) {
      task.assignedTo = bestId;
      task.status = 'assigned';
      await task.save();
    }
  }

  const populated = await applyPopulates(HousekeepingTask.findById(task._id));
  await emitTaskAssigned(populated);

  if (task.assignedTo) {
    await notify(String(task.assignedTo), {
      type: 'housekeeping',
      title: `New cleaning task — room ${room.roomNumber}`,
      message: `${task.taskType} (${task.priority})`,
      link: '/dashboard/housekeeping',
    });
  }
  if (task.priority === 'urgent') {
    await notify('housekeeping', {
      type: 'housekeeping',
      title: `Urgent cleaning — room ${room.roomNumber}`,
      message: `${task.taskType} task needs urgent attention.`,
      link: '/dashboard/housekeeping',
    });
  }
  notifyDashboard('housekeeping:created');

  return res.status(201).json(ApiResponse.success({ task: populated }, 'Housekeeping task created', 201));
});

const assignTask = asyncHandler(async (req, res) => {
  const task = await HousekeepingTask.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Housekeeping task not found');
  if (['completed', 'skipped'].includes(task.status)) {
    throw new ApiError(400, `A ${task.status} task cannot be assigned`);
  }

  const assignee = await assertHousekeeper(req.body.assignedTo);
  task.assignedTo = assignee._id;
  if (task.status === 'pending') task.status = 'assigned';
  await task.save();

  const populated = await applyPopulates(HousekeepingTask.findById(task._id));
  await emitTaskAssigned(populated);
  await notify(String(assignee._id), {
    type: 'housekeeping',
    title: `Cleaning task assigned — room ${populated.room?.roomNumber || ''}`,
    message: `${task.taskType} (${task.priority})`,
    link: '/dashboard/housekeeping',
  });
  notifyDashboard('housekeeping:assigned');

  return res.status(200).json(ApiResponse.success({ task: populated }, 'Task assigned'));
});

const startTask = asyncHandler(async (req, res) => {
  const task = await HousekeepingTask.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Housekeeping task not found');
  assertCanWorkTask(req, task);
  if (!['pending', 'assigned'].includes(task.status)) {
    throw new ApiError(400, `Cannot start a task with status ${task.status}`);
  }

  task.status = 'in_progress';
  task.startedAt = new Date();
  await task.save();

  const populated = await applyPopulates(HousekeepingTask.findById(task._id));
  notifyDashboard('housekeeping:started');
  return res.status(200).json(ApiResponse.success({ task: populated }, 'Task started'));
});

const completeTask = asyncHandler(async (req, res) => {
  const task = await HousekeepingTask.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Housekeeping task not found');
  assertCanWorkTask(req, task);
  if (['completed', 'skipped'].includes(task.status)) {
    throw new ApiError(400, `Cannot complete a task with status ${task.status}`);
  }

  if (req.body.notes !== undefined) task.notes = req.body.notes;
  const reportedIssues = (req.body.reportedIssues || []).map((s) => String(s).trim()).filter(Boolean);
  if (reportedIssues.length) task.reportedIssues = reportedIssues;
  if (!task.startedAt) task.startedAt = new Date();
  task.status = 'completed';
  await task.save();

  const room = await Room.findById(task.room);
  const createdIssues = [];
  for (const issue of reportedIssues) {
    const bestMaintId = await findBestStaffMember('maintenance', 'MaintenanceRequest');
    const maintenance = await MaintenanceRequest.create({
      room: task.room,
      area: 'room',
      issue,
      category: 'other',
      priority: task.priority,
      status: 'open',
      reportedBy: req.user.id,
      ...(bestMaintId ? { assignedTo: bestMaintId } : {}),
    });
    createdIssues.push(maintenance);
    if (bestMaintId) {
      emitToUser(String(bestMaintId), 'maintenance:requestAssigned', {
        requestId: String(maintenance._id),
        requestNumber: maintenance.requestNumber,
        roomNumber: room ? room.roomNumber : undefined,
        issue,
      });
    }
    emitEvent('maintenance:requestCreated', {
      requestId: String(maintenance._id),
      requestNumber: maintenance.requestNumber,
      roomNumber: room ? room.roomNumber : undefined,
      issue,
      priority: maintenance.priority,
    });
    if (maintenance.priority === 'urgent') {
      await notify('maintenance', {
        type: 'maintenance',
        title: `Urgent maintenance — room ${room?.roomNumber || ''}`,
        message: issue,
        link: '/dashboard/maintenance',
      });
    }
  }

  if (room && room.status === 'cleaning') {
    room.status = 'available';
    await room.save();
  }

  emitEvent('housekeeping:taskCompleted', {
    taskId: String(task._id),
    roomNumber: room ? room.roomNumber : undefined,
    durationMinutes: task.durationMinutes,
  });
  emitToHousekeeping('housekeeping:taskUpdated', { taskId: String(task._id), status: 'completed' });
  notifyDashboard('housekeeping:completed');

  const populated = await applyPopulates(HousekeepingTask.findById(task._id));
  return res.status(200).json(
    ApiResponse.success({ task: populated, maintenanceRequests: createdIssues }, 'Task completed')
  );
});

module.exports = {
  listTasks,
  myTasks,
  taskStats,
  teamWorkload,
  createTask,
  assignTask,
  startTask,
  completeTask,
  emitTaskAssigned,
};
