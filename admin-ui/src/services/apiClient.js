/**
 * Axios API Client
 * Centralized HTTP client with auth interceptors, error handling, and timeout.
 */
import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1/admin',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Request Interceptor ─────────────────────────────────────
apiClient.interceptors.request.use(
  (config) => {
    // Strategy 1: JWT token (preferred)
    const token = localStorage.getItem('admin_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }

    // Strategy 2: Legacy X-Admin-Secret fallback
    const secret = localStorage.getItem('admin_secret');
    if (!token && secret) {
      config.headers['X-Admin-Secret'] = secret;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response Interceptor ────────────────────────────────────
apiClient.interceptors.response.use(
  (response) => {
    // Backend wraps everything in { success: true, data: { ... } }
    // Unwrap automatically so consumers just get `data`
    return response.data?.data !== undefined ? response.data : response;
  },
  (error) => {
    const status = error.response?.status;
    const errorData = error.response?.data?.error || {};

    // Auto-redirect on auth failures
    if (status === 401) {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      // Only redirect if not already on login page
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }

    // Build a clean error object for consumers
    const apiError = new Error(errorData.message || error.message || 'An unexpected error occurred');
    apiError.status = status;
    apiError.code = errorData.code || 'UNKNOWN_ERROR';
    apiError.data = errorData;

    return Promise.reject(apiError);
  }
);

export default apiClient;
