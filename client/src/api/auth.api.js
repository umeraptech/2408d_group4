import api from './axios';

const unwrap = (res) => res.data.data;

export const authApi = {
  login: (email, password) => api.post('/auth/login', { email, password }).then(unwrap),
  register: (payload) => api.post('/auth/register', payload).then(unwrap),
  verifyEmail: (email, code) => api.post('/auth/verify-email', { email, code }).then(unwrap),
  resendVerify: (email) => api.post('/auth/resend-verify', { email }).then(unwrap),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then(unwrap),
  resetPassword: (email, token, newPassword) =>
    api.post('/auth/reset-password', { email, token, newPassword }).then(unwrap),
  changePassword: (currentPassword, newPassword) =>
    api.post('/auth/change-password', { currentPassword, newPassword }).then(unwrap),
  logout: () => api.post('/auth/logout').then(unwrap),
  me: () => api.get('/auth/me', { silent: true }).then(unwrap),
  refresh: () => api.post('/auth/refresh').then(unwrap),
  googleUrl: '/api/auth/google',
};
