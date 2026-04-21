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

// Bounces
export const listBounces = (params) =>
  api.get('/admin/bounces', { params });

export const getBounce = (id) =>
  api.get(`/admin/bounces/${id}`);

export const getBounceStats = (days = 30) =>
  api.get('/admin/bounces/stats', { params: { days } });

// Organizations
export const listOrganizations = (params) =>
  api.get('/admin/organizations', { params });

export const getOrganization = (id) =>
  api.get(`/admin/organizations/${id}`);

export const suspendOrganization = (id) =>
  api.post(`/admin/organizations/${id}/suspend`);

export const activateOrganization = (id) =>
  api.post(`/admin/organizations/${id}/activate`);

export const removeOrgMember = (orgId, memberId) =>
  api.delete(`/admin/organizations/${orgId}/members/${memberId}`);

// Billing
export const getBillingStats = () =>
  api.get('/admin/billing/stats');

export const listSubscriptions = (params) =>
  api.get('/admin/billing/subscriptions', { params });

export const getSubscription = (id) =>
  api.get(`/admin/billing/subscriptions/${id}`);

export const listInvoices = (params) =>
  api.get('/admin/billing/invoices', { params });

export const getUserUsage = (userId, params) =>
  api.get(`/admin/billing/usage/${userId}`, { params });

// Mailboxes
export const listMailboxes = (params) =>
  api.get('/admin/mailboxes', { params });

export const getMailbox = (id) =>
  api.get(`/admin/mailboxes/${id}`);

export const suspendMailbox = (id) =>
  api.post(`/admin/mailboxes/${id}/suspend`);

export const activateMailbox = (id) =>
  api.post(`/admin/mailboxes/${id}/activate`);

export const updateMailboxQuota = (id, quotaMb) =>
  api.patch(`/admin/mailboxes/${id}/quota`, { quotaMb });

// Providers
export const listProviders = (params) =>
  api.get('/admin/providers', { params });

export const getProvider = (id) =>
  api.get(`/admin/providers/${id}`);

export const suspendProvider = (id) =>
  api.post(`/admin/providers/${id}/suspend`);

export const activateProvider = (id) =>
  api.post(`/admin/providers/${id}/activate`);

export const resetProviderFailures = (id) =>
  api.post(`/admin/providers/${id}/reset-failures`);

// Domains
export const listDomains = (params) =>
  api.get('/admin/domains', { params });

export const forceVerifyDomain = (id) =>
  api.post(`/admin/domains/${id}/verify-force`);

export const suspendDomain = (id) =>
  api.post(`/admin/domains/${id}/suspend`);

// API Keys
export const listApiKeys = (params) =>
  api.get('/admin/api-keys', { params });

export const revokeApiKey = (id) =>
  api.post(`/admin/api-keys/${id}/revoke`);

export const regenerateApiKey = (id) =>
  api.post(`/admin/api-keys/${id}/regenerate`);

// Plans
export const listPlans = (params) =>
  api.get('/admin/plans', { params });

// System
export const getSystemHealth = () =>
  api.get('/admin/system/health');

export const getAuditLogs = (params) =>
  api.get('/admin/system/audit-logs', { params });

export default api;
