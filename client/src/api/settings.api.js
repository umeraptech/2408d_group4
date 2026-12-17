import api from './axios';

const unwrap = (res) => res.data.data;

export const settingsApi = {
  get: () => api.get('/settings').then(unwrap),
  update: (payload) => api.patch('/settings', payload).then(unwrap),
  updateIntegration: (name, payload) => api.patch(`/settings/integrations/${name}`, payload).then(unwrap),
};
