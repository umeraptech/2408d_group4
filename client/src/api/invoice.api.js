import api from './axios';

const unwrap = (res) => res.data.data;

export const invoiceApi = {
  list: (params) => api.get('/invoices', { params }).then(unwrap),
  stats: () => api.get('/invoices/stats').then(unwrap),
  get: (id) => api.get(`/invoices/${id}`).then(unwrap),
  create: (reservationId) => api.post('/invoices', { reservationId }).then(unwrap),
  addLineItem: (id, payload) => api.post(`/invoices/${id}/line-item`, payload).then(unwrap),
  recordPayment: (id, payload) => api.post(`/invoices/${id}/payment`, payload).then(unwrap),
  emailInvoice: (id) => api.post(`/invoices/${id}/email`, {}).then(unwrap),
  cancel: (id, reason) => api.patch(`/invoices/${id}/cancel`, { reason }).then(unwrap),
  pdfUrl: (id) => `/api/invoices/${id}/pdf`,
  downloadPdf: (id) => api.get(`/invoices/${id}/pdf`, { responseType: 'blob' }),
};
