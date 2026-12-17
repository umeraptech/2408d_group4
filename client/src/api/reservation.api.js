import api from './axios';

const unwrap = (res) => res.data.data;

export const reservationApi = {
  list: (params) => api.get('/reservations', { params }).then(unwrap),
  mine: (params) => api.get('/reservations/mine', { params }).then(unwrap),
  today: () => api.get('/reservations/today').then(unwrap),
  stats: () => api.get('/reservations/stats').then(unwrap),
  get: (id) => api.get(`/reservations/${id}`).then(unwrap),
  create: (payload) => api.post('/reservations', payload).then(unwrap),
  update: (id, payload) => api.patch(`/reservations/${id}`, payload).then(unwrap),
  confirm: (id) => api.patch(`/reservations/${id}/confirm`, {}).then(unwrap),
  checkIn: (id) => api.patch(`/reservations/${id}/check-in`, {}).then(unwrap),
  checkOut: (id) => api.patch(`/reservations/${id}/check-out`, {}).then(unwrap),
  noShow: (id) => api.patch(`/reservations/${id}/no-show`, {}).then(unwrap),
  cancel: (id, reason, applyFee) => api.post(`/reservations/${id}/cancel`, { reason, ...(applyFee !== undefined ? { applyFee } : {}) }).then(unwrap),
};
