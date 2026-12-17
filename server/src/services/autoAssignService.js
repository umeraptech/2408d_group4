const User = require('../models/User');
const { logger } = require('../config/logger');

const ACTIVE_STATUSES = {
  HousekeepingTask: ['pending', 'assigned', 'in_progress'],
  MaintenanceRequest: ['open', 'in_progress'],
  ServiceRequest: ['requested', 'confirmed', 'in_progress'],
};

// Service type -> staff sub-role that normally handles it.
const SERVICE_TO_STAFF_ROLE = {
  room_service: 'housekeeping',
  wake_up_call: 'housekeeping',
  late_checkout: 'receptionist',
  extra_pillows: 'housekeeping',
  transportation: 'receptionist',
  spa_booking: 'receptionist',
  other: 'manager',
};

/**
 * Find the least-busy eligible staff member for a sub-role.
 * Eligible = staff role + sub-role, active, on duty (with fallback to off-duty active staff).
 * Free staff (0 active tasks) win; if everyone is busy, the fewest active tasks wins.
 * @param {string} staffRole - 'housekeeping' | 'maintenance' | 'receptionist' | 'manager'
 * @param {string} taskModelName - 'HousekeepingTask' | 'MaintenanceRequest' | 'ServiceRequest'
 * @returns {Promise<ObjectId|null>} best staff id, or null when nobody is eligible
 */
async function findBestStaffMember(staffRole, taskModelName) {
  let eligibleStaff = await User.find({
    role: 'staff',
    staffRole,
    status: 'active',
    isOnDuty: true,
  }).select('_id firstName lastName');

  logger.info(`Auto-assign (${staffRole} / ${taskModelName}): found ${eligibleStaff.length} on-duty staff member(s)`);

  if (!eligibleStaff.length) {
    eligibleStaff = await User.find({
      role: 'staff',
      staffRole,
      status: 'active',
    }).select('_id firstName lastName');

    if (eligibleStaff.length) {
      logger.warn(`No on-duty ${staffRole} staff found, assigning to off-duty staff member (${eligibleStaff.length} active found)`);
    }
  }

  if (!eligibleStaff.length) {
    logger.warn(`No eligible active ${staffRole} staff available for auto-assignment`);
    return null;
  }

  const TaskModel = require(`../models/${taskModelName}`);
  const activeStatuses = ACTIVE_STATUSES[taskModelName] || [];
  const taskCounts = await TaskModel.aggregate([
    { $match: { status: { $in: activeStatuses } } },
    { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
  ]);

  const countMap = new Map(taskCounts.map((t) => [String(t._id), t.count]));
  const scored = eligibleStaff.map((staff) => ({
    staff,
    activeTasks: countMap.get(String(staff._id)) || 0,
  }));
  scored.sort((a, b) => a.activeTasks - b.activeTasks);

  const best = scored[0];
  logger.info(
    `Auto-assignment selected: ${best.staff.firstName} ${best.staff.lastName} (${best.activeTasks} active tasks, role ${staffRole})`
  );
  return best.staff._id;
}

async function findBestForServiceRequest(serviceType) {
  const targetRole = SERVICE_TO_STAFF_ROLE[serviceType] || 'manager';
  return findBestStaffMember(targetRole, 'ServiceRequest');
}

module.exports = { findBestStaffMember, findBestForServiceRequest, SERVICE_TO_STAFF_ROLE };
