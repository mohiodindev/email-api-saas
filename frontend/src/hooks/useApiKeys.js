import { useContext } from 'react'
import { ApiKeyContext } from '../contexts/ApiKeyContext'

export const useApiKeys = () => {
  const context = useContext(ApiKeyContext)
  if (!context) {
    throw new Error('useApiKeys must be used within ApiKeyProvider')
  }
  return context
}
