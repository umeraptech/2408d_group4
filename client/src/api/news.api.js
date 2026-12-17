import api from './axios';

const unwrap = (res) => res.data.data;
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export const newsApi = {
  list: (params) => api.get('/news', { params }).then(unwrap),
  listAdmin: (params) => api.get('/news/admin', { params }).then(unwrap),
  getById: (id) => api.get(`/news/${id}`).then(unwrap),
  create: (formData) => api.post('/news', formData, multipart).then(unwrap),
  update: (id, formData) => api.patch(`/news/${id}`, formData, multipart).then(unwrap),
  remove: (id) => api.delete(`/news/${id}`).then(unwrap),
};
