import api from './axios';

const unwrap = (res) => res.data.data;

export const housekeepingApi = {
  list: (params) => api.get('/housekeeping', { params }).then(unwrap),
  myTasks: (params) => api.get('/housekeeping/my-tasks', { params }).then(unwrap),
  stats: () => api.get('/housekeeping/stats').then(unwrap),
  teamWorkload: () => api.get('/housekeeping/team-workload').then(unwrap),
  create: (payload) => api.post('/housekeeping', payload).then(unwrap),
  assign: (id, assignedTo) => api.patch(`/housekeeping/${id}/assign`, { assignedTo }).then(unwrap),
  start: (id) => api.patch(`/housekeeping/${id}/start`, {}).then(unwrap),
  complete: (id, payload) => api.patch(`/housekeeping/${id}/complete`, payload).then(unwrap),
};
