const Notification = require('../models/Notification');
const ApiResponse = require('../utils/ApiResponse');
const { ApiError, asyncHandler } = require('../utils/errors');

function visibilityFilter(req) {
  const roles = [req.user.role, req.user.staffRole].filter(Boolean);
  return {
    $or: [
      { recipient: req.user.id },
      { recipientRole: { $in: roles } },
    ],
  };
}

const listNotifications = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter = visibilityFilter(req);
  if (req.query.unreadOnly === 'true') {
    filter.$and = [{ isRead: false }];
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort('-createdAt').skip((page - 1) * limit).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...visibilityFilter(req), isRead: false }),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      { notifications, unreadCount, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      'Notifications retrieved'
    )
  );
});

const unreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ ...visibilityFilter(req), isRead: false });
  return res.status(200).json(ApiResponse.success({ unreadCount: count }, 'Unread count retrieved'));
});

async function loadVisibleNotification(req) {
  const notification = await Notification.findById(req.params.id);
  if (!notification) throw new ApiError(404, 'Notification not found');
  const roles = [req.user.role, req.user.staffRole].filter(Boolean);
  const visible =
    (notification.recipient && String(notification.recipient) === String(req.user.id)) ||
    (notification.recipientRole && roles.includes(notification.recipientRole));
  if (!visible) throw new ApiError(403, 'This notification does not belong to you');
  return notification;
}

const markRead = asyncHandler(async (req, res) => {
  const notification = await loadVisibleNotification(req);
  notification.isRead = true;
  notification.readAt = new Date();
  await notification.save();
  return res.status(200).json(ApiResponse.success({ notification }, 'Notification marked as read'));
});

const markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { ...visibilityFilter(req), isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return res.status(200).json(
    ApiResponse.success({ modifiedCount: result.modifiedCount }, 'All notifications marked as read')
  );
});

module.exports = { listNotifications, unreadCount, markRead, markAllRead };
