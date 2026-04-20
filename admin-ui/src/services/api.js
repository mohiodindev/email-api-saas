import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('adminToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || '';
      const isLoginRequest = url.includes('/admin/auth/login');
      if (!isLoginRequest) {
        const code = error.response?.data?.error?.code;
        if (code === 'ADMIN_AUTH_REQUIRED' || code === 'ADMIN_AUTH_FAILED') {
          localStorage.removeItem('adminToken');
          localStorage.removeItem('adminUser');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

// Admin Auth
export const adminLogin = (email, password) =>
  api.post('/admin/auth/login', { email, password });

export const adminLogout = () =>
  api.post('/admin/auth/logout');

export const adminMe = () =>
  api.get('/admin/auth/me');

// Stats Dashboard
export const getStatsOverview = () =>
  api.get('/admin/stats/overview');

export const getDailyVolume = (days = 30) =>
  api.get('/admin/stats/daily-volume', { params: { days } });

export const getTopSenders = (limit = 10, days = 30) =>
  api.get('/admin/stats/top-senders', { params: { limit, days } });

// Users
export const listUsers = (params) =>
  api.get('/admin/users', { params });

export const getUser = (id) =>
  api.get(`/admin/users/${id}`);

export const suspendUser = (id) =>
  api.post(`/admin/users/${id}/suspend`);

export const activateUser = (id) =>
  api.post(`/admin/users/${id}/activate`);

export const changePlan = (id, planId) =>
  api.post(`/admin/users/${id}/change-plan`, { planId });

// Emails
export const listEmails = (params) =>
  api.get('/admin/emails', { params });

export const getEmail = (id) =>
  api.get(`/admin/emails/${id}`);

// Suppressions
export const listSuppressions = (params) =>
  api.get('/admin/suppressions', { params });

export const getSuppression = (id) =>
  api.get(`/admin/suppressions/${id}`);

export const addSuppression = (data) =>
  api.post('/admin/suppressions', data);

export const removeSuppression = (id) =>
  api.delete(`/admin/suppressions/${id}`);

export const bulkRemoveSuppressions = (ids) =>
  api.post('/admin/suppressions/bulk-remove', { ids });

// System
export const getAuditLogs = (params) =>
  api.get('/admin/system/audit-logs', { params });

export default api;
