import api, { extractData } from './api'

const domainService = {
  listDomains: async () => {
    const response = await api.get('/domains')
    return extractData(response)
  },

  getDomain: async (domainId) => {
    const response = await api.get(`/domains/${domainId}`)
    return extractData(response)
  },

  addDomain: async (domainName) => {
    const response = await api.post('/domains', { domainName })
    return extractData(response)
  },

  verifyDomain: async (domainId) => {
    const response = await api.post(`/domains/${domainId}/verify`, {})
    return extractData(response)
  },

  checkDnsRecords: async (domainId) => {
    const response = await api.post(`/domains/${domainId}/check-dns`, {})
    return extractData(response)
  },

  deleteDomain: async (domainId) => {
    const response = await api.delete(`/domains/${domainId}`)
    return extractData(response)
  },
}

export default domainService

