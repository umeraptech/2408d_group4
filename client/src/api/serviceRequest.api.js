import api from './axios';

const unwrap = (res) => res.data.data;

export const serviceRequestApi = {
  list: (params) => api.get('/service-requests', { params }).then(unwrap),
  mine: (params) => api.get('/service-requests/mine', { params }).then(unwrap),
  create: (payload) => api.post('/service-requests', payload).then(unwrap),
  updateStatus: (id, status) => api.patch(`/service-requests/${id}/status`, { status }).then(unwrap),
  assign: (id, assignedTo) => api.patch(`/service-requests/${id}/assign`, { assignedTo }).then(unwrap),
};
