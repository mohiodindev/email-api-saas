/**
 * Admin Service
 * Maps every backend /api/v1/admin/* endpoint to a callable function.
 * All functions return unwrapped data (interceptor handles envelope).
 */
import apiClient from './apiClient';

// ══════════════════════════════════════════════════════════════
// AUTH
// ══════════════════════════════════════════════════════════════

export const authService = {
  login: (email, password) =>
    apiClient.post('/auth/login', { email, password }),

  logout: () =>
    apiClient.post('/auth/logout'),

  getMe: () =>
    apiClient.get('/auth/me'),
};

// ══════════════════════════════════════════════════════════════
// USERS
// ══════════════════════════════════════════════════════════════

export const userService = {
  /**
   * @param {{ limit?: number, offset?: number, status?: string, search?: string }} params
   * @returns {{ users: [], total: number, limit: number, offset: number }}
   */
  list: (params = {}) =>
    apiClient.get('/users', { params }),

  getById: (id) =>
    apiClient.get(`/users/${id}`),

  suspend: (id) =>
    apiClient.post(`/users/${id}/suspend`),

  activate: (id) =>
    apiClient.post(`/users/${id}/activate`),

  changePlan: (userId, planId) =>
    apiClient.post(`/users/${userId}/change-plan`, { planId }),

  assignPlan: (userId, planId) =>
    apiClient.post(`/users/${userId}/assign-plan`, { planId }),

  extendPlan: (userId, days) =>
    apiClient.post(`/users/${userId}/extend-plan`, { days }),
};

// ══════════════════════════════════════════════════════════════
// DOMAINS
// ══════════════════════════════════════════════════════════════

export const domainService = {
  /**
   * @param {{ limit?: number, offset?: number, userId?: string, status?: string }} params
   * @returns {{ domains: [], total: number, limit: number, offset: number }}
   */
  list: (params = {}) =>
    apiClient.get('/domains', { params }),

  forceVerify: (id) =>
    apiClient.post(`/domains/${id}/verify-force`),

  suspend: (id) =>
    apiClient.post(`/domains/${id}/suspend`),
};

// ══════════════════════════════════════════════════════════════
// EMAILS
// ══════════════════════════════════════════════════════════════

export const emailService = {
  /**
   * @param {{ limit?: number, offset?: number, status?: string, domainId?: string, userId?: string }} params
   * @returns {{ emails: [], total: number, limit: number, offset: number }}
   */
  list: (params = {}) =>
    apiClient.get('/emails', { params }),

  getById: (id) =>
    apiClient.get(`/emails/${id}`),
};

// ══════════════════════════════════════════════════════════════
// PLANS
// ══════════════════════════════════════════════════════════════

export const planService = {
  /**
   * @returns {{ plans: [] }}
   */
  list: () =>
    apiClient.get('/plans'),
};

// ══════════════════════════════════════════════════════════════
// API KEYS
// ══════════════════════════════════════════════════════════════

export const apiKeyService = {
  /**
   * @param {{ limit?: number, offset?: number, userId?: string, status?: string }} params
   * @returns {{ apiKeys: [], total: number, limit: number, offset: number }}
   */
  list: (params = {}) =>
    apiClient.get('/api-keys', { params }),

  revoke: (id) =>
    apiClient.post(`/api-keys/${id}/revoke`),

  regenerate: (id) =>
    apiClient.post(`/api-keys/${id}/regenerate`),
};

// ══════════════════════════════════════════════════════════════
// SYSTEM
// ══════════════════════════════════════════════════════════════

export const systemService = {
  getHealth: () =>
    apiClient.get('/system/health'),

  /**
   * @param {{ limit?: number, offset?: number, action?: string, targetType?: string }} params
   * @returns {{ logs: [], total: number, limit: number, offset: number }}
   */
  getAuditLogs: (params = {}) =>
    apiClient.get('/system/audit-logs', { params }),
};
