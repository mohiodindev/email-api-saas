import api, { extractData } from './api'

const analyticsService = {
  getOverview: async ({ startDate, endDate, domainId } = {}) => {
    const params = new URLSearchParams()
    if (startDate) params.append('startDate', startDate)
    if (endDate) params.append('endDate', endDate)
    if (domainId) params.append('domainId', domainId)
    
    const response = await api.get(`/analytics/overview?${params.toString()}`)
    return extractData(response)
  },

  getDailyStats: async ({ startDate, endDate, domainId, days } = {}) => {
    const params = new URLSearchParams()
    if (startDate) params.append('startDate', startDate)
    if (endDate) params.append('endDate', endDate)
    if (domainId) params.append('domainId', domainId)
    if (days) params.append('days', days)
    
    const response = await api.get(`/analytics/daily?${params.toString()}`)
    return extractData(response)
  },

  getDomainStats: async ({ startDate, endDate } = {}) => {
    const params = new URLSearchParams()
    if (startDate) params.append('startDate', startDate)
    if (endDate) params.append('endDate', endDate)
    
    const response = await api.get(`/analytics/domains?${params.toString()}`)
    return extractData(response)
  },

  getUsageStats: async () => {
    const response = await api.get('/analytics/usage')
    return extractData(response)
  },

  getRecentActivity: async (limit = 10) => {
    const params = new URLSearchParams()
    params.append('limit', limit)
    
    const response = await api.get(`/analytics/activity?${params.toString()}`)
    return extractData(response)
  },

  getHourlyDistribution: async (date) => {
    const params = new URLSearchParams()
    params.append('date', date)
    
    const response = await api.get(`/analytics/hourly?${params.toString()}`)
    return extractData(response)
  },
}

export default analyticsService

