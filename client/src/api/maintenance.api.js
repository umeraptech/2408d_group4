import api from './axios';

const unwrap = (res) => res.data.data;

export const maintenanceApi = {
  list: (params) => api.get('/maintenance', { params }).then(unwrap),
  stats: () => api.get('/maintenance/stats').then(unwrap),
  create: (payload) => api.post('/maintenance', payload).then(unwrap),
  assign: (id, assignedTo) => api.patch(`/maintenance/${id}/assign`, { assignedTo }).then(unwrap),
  start: (id) => api.patch(`/maintenance/${id}/start`, {}).then(unwrap),
  resolve: (id, resolutionNotes) => api.patch(`/maintenance/${id}/resolve`, { resolutionNotes }).then(unwrap),
};
