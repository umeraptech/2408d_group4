import api from './axios';

const unwrap = (res) => res.data.data;

export const reportApi = {
  dashboard: () => api.get('/reports/dashboard').then(unwrap),
  revenueMonthly: (year) => api.get('/reports/revenue/monthly', { params: { year } }).then(unwrap),
  revenueByRoomType: (year) => api.get('/reports/revenue/by-room-type', { params: { year } }).then(unwrap),
  bookingsBySource: () => api.get('/reports/bookings/by-source').then(unwrap),
  guestDemographics: () => api.get('/reports/guests/demographics').then(unwrap),
  occupancyTrend: (days = 30) => api.get('/reports/occupancy/trend', { params: { days } }).then(unwrap),
};
