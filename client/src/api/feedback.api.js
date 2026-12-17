import api from './axios';

const unwrap = (res) => res.data.data;

export const feedbackApi = {
  list: (params) => api.get('/feedback', { params }).then(unwrap),
  mine: () => api.get('/feedback/mine').then(unwrap),
  stats: () => api.get('/feedback/stats').then(unwrap),
  create: (payload) => api.post('/feedback', payload).then(unwrap),
  reply: (id, text) => api.patch(`/feedback/${id}/reply`, { text }).then(unwrap),
};
