import api, { extractData } from './api'

const authService = {
  register: async (name, email, password) => {
    const response = await api.post('/auth/register', { name, email, password })
    return extractData(response)
  },

  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password })
    return extractData(response)
  },

  verifyEmail: async (token) => {
    const response = await api.get(`/auth/verify/${token}`)
    return extractData(response)
  },

  forgotPassword: async (email) => {
    const response = await api.post('/auth/forgot-password', { email })
    return extractData(response)
  },

  resetPassword: async (token, password) => {
    const response = await api.post('/auth/reset-password', { token, password })
    return extractData(response)
  },

  refreshToken: async (refreshToken) => {
    const response = await api.post('/auth/refresh-token', { refreshToken })
    return extractData(response)
  },

  getProfile: async (accessToken) => {
    const config = accessToken 
      ? { headers: { Authorization: `Bearer ${accessToken}` } }
      : {}
    const response = await api.get('/auth/profile', config)
    return extractData(response)
  },
}

export default authService

