import axios from 'axios';
import toast from 'react-hot-toast';
import { tokenStorage, clearAuthStorage } from '../utils/storage';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

// AuthContext registers a logout handler to avoid a circular import.
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

api.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshPromise = null;

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post('/api/auth/refresh', {}, { withCredentials: true })
      .then((res) => {
        const token = res.data?.data?.accessToken;
        if (token) tokenStorage.set(token);
        return token;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function friendlyError(error) {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (error?.response?.status === 429) return 'Too many requests — please wait a moment and try again.';
  if (error?.code === 'ERR_NETWORK') return 'Cannot reach the server. Please try again later.';
  return 'Something went wrong. Please try again.';
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const url = original?.url || '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/register');

    if (error.response?.status === 401 && original && !original._retry && !isAuthEndpoint) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        if (token) {
          original.headers.Authorization = `Bearer ${token}`;
          return api(original);
        }
        throw error;
      } catch {
        clearAuthStorage();
        if (onUnauthorized) onUnauthorized();
        return Promise.reject(error);
      }
    }

    if (error.response?.status === 401 && !isAuthEndpoint) {
      clearAuthStorage();
      if (onUnauthorized) onUnauthorized();
    }

    if (!original?.silent) {
      toast.error(friendlyError(error));
    }
    return Promise.reject(error);
  }
);

export default api;
