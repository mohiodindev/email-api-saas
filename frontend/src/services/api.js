import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
})

// ─── Token Management ──────────────────────────────────────────
const getStoredTokens = () => {
  try {
    const stored = localStorage.getItem('tokens')
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

const getStoredApiKey = () => {
  try {
    const stored = localStorage.getItem('activeApiKey')
    return stored || null
  } catch {
    return null
  }
}

// ─── Request Interceptor ───────────────────────────────────────
api.interceptors.request.use(
  (config) => {
    // Auto-attach JWT for endpoints that need it
    const jwtEndpoints = ['/auth/profile', '/domains', '/api-keys']
    const needsJwt = jwtEndpoints.some(e => config.url?.includes(e)) && 
                     !config.url?.includes('/auth/login') &&
                     !config.url?.includes('/auth/register') &&
                     !config.url?.includes('/auth/refresh-token') &&
                     !config.url?.includes('/auth/forgot-password') &&
                     !config.url?.includes('/auth/reset-password') &&
                     !config.url?.includes('/auth/verify')

    if (needsJwt && !config.headers.Authorization) {
      const tokens = getStoredTokens()
      if (tokens?.accessToken) {
        config.headers.Authorization = `Bearer ${tokens.accessToken}`
      }
    }

    // Auto-attach API key for endpoints that need it
    const apiKeyEndpoints = ['/send-email', '/emails', '/analytics']
    const needsApiKey = apiKeyEndpoints.some(e => config.url?.includes(e))
    
    if (needsApiKey && !config.headers['X-API-Key']) {
      const apiKey = getStoredApiKey()
      if (apiKey) {
        config.headers['X-API-Key'] = apiKey
      }
    }

    return config
  },
  (error) => Promise.reject(error)
)

// ─── Response Interceptor ──────────────────────────────────────
let isRefreshing = false
let failedQueue = []

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    // Handle 401 Unauthorized - try token refresh
    if (error.response?.status === 401 && 
        !originalRequest._retry && 
        !originalRequest.url?.includes('/auth/login') &&
        !originalRequest.url?.includes('/auth/refresh-token')) {
      
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`
            return api(originalRequest)
          })
          .catch((err) => Promise.reject(err))
      }

      originalRequest._retry = true
      isRefreshing = true

      const tokens = getStoredTokens()
      if (!tokens?.refreshToken) {
        localStorage.removeItem('tokens')
        window.location.href = '/login'
        return Promise.reject(error)
      }

      try {
        const response = await axios.post(
          `${API_BASE_URL}/auth/refresh-token`,
          { refreshToken: tokens.refreshToken }
        )
        
        const responseData = response.data.data || response.data
        const newTokens = {
          accessToken: responseData.accessToken,
          refreshToken: responseData.refreshToken,
        }
        localStorage.setItem('tokens', JSON.stringify(newTokens))
        
        api.defaults.headers.common.Authorization = `Bearer ${newTokens.accessToken}`
        originalRequest.headers.Authorization = `Bearer ${newTokens.accessToken}`
        
        processQueue(null, newTokens.accessToken)
        return api(originalRequest)
      } catch (refreshError) {
        processQueue(refreshError, null)
        localStorage.removeItem('tokens')
        localStorage.removeItem('activeApiKey')
        window.location.href = '/login'
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  }
)

// ─── Helper to extract data from nested response ───────────────
export const extractData = (response) => {
  if (!response) return null
  return response.data?.data || response.data || null
}

export default api

