import api from './axios';

const unwrap = (res) => res.data.data;

export const notificationApi = {
  list: (params) => api.get('/notifications', { params, silent: true }).then(unwrap),
  unreadCount: () => api.get('/notifications/unread-count', { silent: true }).then(unwrap),
  markRead: (id) => api.patch(`/notifications/${id}/read`, {}).then(unwrap),
  markAllRead: () => api.patch('/notifications/read-all', {}).then(unwrap),
};
