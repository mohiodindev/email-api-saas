import api, { extractData } from './api'

const apiKeyService = {
  listApiKeys: async () => {
    const response = await api.get('/api-keys')
    return extractData(response)
  },

  getApiKey: async (keyId) => {
    const response = await api.get(`/api-keys/${keyId}`)
    return extractData(response)
  },

  createApiKey: async (domainId, keyName, expiresAt) => {
    const payload = { domainId, keyName }
    if (expiresAt) {
      payload.expiresAt = expiresAt
    }
    const response = await api.post('/api-keys', payload)
    return extractData(response)
  },

  revokeApiKey: async (keyId) => {
    const response = await api.delete(`/api-keys/${keyId}`)
    return extractData(response)
  },
}

export default apiKeyService

