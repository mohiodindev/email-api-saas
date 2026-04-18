import api, { extractData } from './api'

const emailLogService = {
  listEmailLogs: async ({ limit = 50, offset = 0, status, domainId } = {}) => {
    const params = new URLSearchParams()
    if (limit) params.append('limit', limit)
    if (offset) params.append('offset', offset)
    if (status) params.append('status', status)
    if (domainId) params.append('domainId', domainId)
    
    const response = await api.get(`/emails?${params.toString()}`)
    // Email logs response has pagination meta
    return {
      ...extractData(response),
      meta: response.data?.meta,
    }
  },

  getEmailLog: async (logId) => {
    const response = await api.get(`/emails/${logId}`)
    return extractData(response)
  },

  sendEmail: async ({ from, to, subject, text, html }) => {
    const response = await api.post('/send-email', { from, to, subject, text, html })
    return extractData(response)
  },
}

export default emailLogService

