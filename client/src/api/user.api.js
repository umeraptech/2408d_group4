import api from './axios';

const unwrap = (res) => res.data.data;

export const userApi = {
  list: (params) => api.get('/users', { params }).then(unwrap),
  staffDirectory: (params) => api.get('/users/staff/directory', { params }).then(unwrap),
  guestDirectory: (params) => api.get('/users/guests/directory', { params }).then(unwrap),
  getFeaturedStaff: () => api.get('/users/staff/featured').then(unwrap),
  get: (id) => api.get(`/users/${id}`).then(unwrap),
  createStaff: (payload) => api.post('/users/staff', payload).then(unwrap),
  update: (id, payload) => api.patch(`/users/${id}`, payload).then(unwrap),
  updateStatus: (id, status) => api.patch(`/users/${id}/status`, { status }).then(unwrap),
  updateDuty: (id, isOnDuty) => api.patch(`/users/${id}/duty`, { isOnDuty }).then(unwrap),
  delete: (id) => api.delete(`/users/${id}`).then(unwrap),
  uploadMyAvatar: (formData) =>
    api.patch('/users/me/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(unwrap),
  uploadAvatar: (userId, formData) =>
    api.patch(`/users/${userId}/avatar`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(unwrap),
  // Raw axios response (not unwrapped) so the profile page can download the PDF file.
  exportMyData: () => api.get('/users/me/export', { responseType: 'blob' }),
  deleteMyAccount: () => api.delete('/users/me').then(unwrap),
  upgradeMembership: (body) => api.post('/users/me/upgrade-membership', body).then(unwrap),
};
