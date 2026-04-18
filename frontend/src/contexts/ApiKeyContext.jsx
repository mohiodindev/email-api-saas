import { createContext, useState, useEffect, useCallback, useRef } from 'react'
import apiKeyService from '../services/apiKeyService'
import { useAuth } from './AuthContext'

export const ApiKeyContext = createContext(null)

export const ApiKeyProvider = ({ children }) => {
  const [apiKeys, setApiKeys] = useState([])
  const [activeKey, setActiveKey] = useState(null)
  const [rawApiKey, setRawApiKey] = useState(() => localStorage.getItem('activeApiKey') || null)
  const [isLoading, setIsLoading] = useState(false)
  const fetchedRef = useRef(false)
  const { isAuthenticated } = useAuth()

  const fetchApiKeys = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await apiKeyService.listApiKeys()
      const keys = data?.apiKeys || []
      setApiKeys(keys)
      
      // Set first active key as selected
      const firstActive = keys.find(k => k.status === 'active')
      if (firstActive) {
        setActiveKey(firstActive)
      }
    } catch (err) {
      console.error('Failed to fetch API keys:', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated && !fetchedRef.current) {
      fetchedRef.current = true
      fetchApiKeys()
    } else if (!isAuthenticated) {
      fetchedRef.current = false
      setApiKeys([])
      setActiveKey(null)
      setRawApiKey(null)
    }
  }, [isAuthenticated, fetchApiKeys])

  const createApiKey = useCallback(async (domainId, keyName, expiresAt) => {
    try {
      const data = await apiKeyService.createApiKey(domainId, keyName, expiresAt)
      
      // Store the raw key immediately for use in analytics/logs
      if (data?.rawKey) {
        localStorage.setItem('activeApiKey', data.rawKey)
        setRawApiKey(data.rawKey)
      }
      
      await fetchApiKeys()
      return { success: true, data }
    } catch (err) {
      return { 
        success: false, 
        error: err.response?.data?.error?.message || 'Failed to create API key' 
      }
    }
  }, [fetchApiKeys])

  const revokeApiKey = useCallback(async (keyId) => {
    try {
      await apiKeyService.revokeApiKey(keyId)
      
      // If revoking the active key, clear the stored raw key
      if (activeKey?.id === keyId) {
        localStorage.removeItem('activeApiKey')
        setRawApiKey(null)
      }
      
      await fetchApiKeys()
      return { success: true }
    } catch (err) {
      return { 
        success: false, 
        error: err.response?.data?.error?.message || 'Failed to revoke API key' 
      }
    }
  }, [fetchApiKeys, activeKey])

  // Allow user to manually set the raw API key (e.g. paste their stored key)
  const setActiveApiKey = useCallback((rawKey) => {
    if (rawKey) {
      localStorage.setItem('activeApiKey', rawKey)
      setRawApiKey(rawKey)
    } else {
      localStorage.removeItem('activeApiKey')
      setRawApiKey(null)
    }
  }, [])

  const value = {
    apiKeys,
    activeKey,
    rawApiKey,
    hasRawKey: !!rawApiKey,
    isLoading,
    fetchApiKeys,
    createApiKey,
    revokeApiKey,
    setActiveKey,
    setActiveApiKey,
  }

  return <ApiKeyContext.Provider value={value}>{children}</ApiKeyContext.Provider>
}

