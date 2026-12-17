import api from './axios';

const unwrap = (res) => res.data.data;
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export const roomApi = {
  listTypes: (params) => api.get('/rooms', { params }).then(unwrap),
  getRoom: (id) => api.get(`/rooms/${id}`).then(unwrap),
  inventory: (params) => api.get('/rooms/inventory', { params }).then(unwrap),
  availability: (params) => api.get('/rooms/availability', { params }).then(unwrap),
  statusSummary: () => api.get('/rooms/status-summary').then(unwrap),
  createType: (formData) =>
    api.post('/rooms/types', formData, multipart).then(unwrap),
  updateRoomType: (id, formData) =>
    api.patch(`/rooms/types/${id}`, formData, multipart).then(unwrap),
  addRoomTypeImage: (id, formData) =>
    api.post(`/rooms/types/${id}/images`, formData, multipart).then(unwrap),
  removeRoomTypeImage: (id, imageId) =>
    api.delete(`/rooms/types/${id}/images/${imageId}`).then(unwrap),
  createRoom: (formData) => api.post('/rooms', formData, multipart).then(unwrap),
  updateRoom: (id, formData) => api.patch(`/rooms/${id}`, formData, multipart).then(unwrap),
  updateRoomStatus: (id, status) => api.patch(`/rooms/${id}/status`, { status }).then(unwrap),
  deleteRoom: (id) => api.delete(`/rooms/${id}`).then(unwrap),
};
