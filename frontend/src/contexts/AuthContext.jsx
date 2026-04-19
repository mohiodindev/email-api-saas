import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import authService from '../services/authService'
import { useToast } from './ToastContext'

const AuthContext = createContext(null)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [tokens, setTokens] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const initialized = useRef(false)
  const navigate = useNavigate()
  const toast = useToast()

  // Initialize auth state from localStorage
  useEffect(() => {
    if (initialized.current) return
    initialized.current = true

    const initAuth = async () => {
      const storedTokens = localStorage.getItem('tokens')
      if (!storedTokens) {
        setIsLoading(false)
        return
      }

      try {
        const parsed = JSON.parse(storedTokens)
        setTokens(parsed)
        
        const profileData = await authService.getProfile(parsed.accessToken)
        if (profileData?.user) {
          setUser(profileData.user)
        }
      } catch (err) {
        console.error('[Auth] Init failed:', err)
        localStorage.removeItem('tokens')
        localStorage.removeItem('activeApiKey')
        setTokens(null)
      } finally {
        setIsLoading(false)
      }
    }

    initAuth()
  }, [])

  const login = useCallback(async (email, password) => {
    try {
      const loginData = await authService.login(email, password)
      
      if (!loginData?.user || !loginData?.accessToken) {
        throw new Error('Invalid response from server')
      }
      
      const newTokens = {
        accessToken: loginData.accessToken,
        refreshToken: loginData.refreshToken,
      }
      
      setTokens(newTokens)
      localStorage.setItem('tokens', JSON.stringify(newTokens))
      
      // Fetch full profile with plan info
      try {
        const profileData = await authService.getProfile(newTokens.accessToken)
        setUser(profileData?.user || loginData.user)
      } catch {
        setUser(loginData.user)
      }
      
      toast.success('Login successful!')
      navigate('/dashboard', { replace: true })
      
      return { success: true }
    } catch (err) {
      console.error('[Auth] Login error:', err)
      const message = err.response?.data?.error?.message || err.message || 'Login failed'
      toast.error(message)
      return { success: false, error: message }
    }
  }, [navigate, toast])

  const register = useCallback(async (name, email, password) => {
    try {
      const data = await authService.register(name, email, password)
      toast.success('Registration successful! Please check your email to verify your account.')
      return { success: true, data }
    } catch (err) {
      const message = err.response?.data?.error?.message || 'Registration failed'
      toast.error(message)
      return { success: false, error: message }
    }
  }, [toast])

  const logout = useCallback(() => {
    setUser(null)
    setTokens(null)
    localStorage.removeItem('tokens')
    localStorage.removeItem('activeApiKey')
    toast.info('You have been logged out')
    navigate('/login')
  }, [navigate, toast])

  const verifyEmail = useCallback(async (token) => {
    try {
      const data = await authService.verifyEmail(token)
      toast.success('Email verified successfully! You can now log in.')
      return { success: true, data }
    } catch (err) {
      const message = err.response?.data?.error?.message || 'Verification failed'
      toast.error(message)
      return { success: false, error: message }
    }
  }, [toast])

  const forgotPassword = useCallback(async (email) => {
    try {
      await authService.forgotPassword(email)
      toast.success('If an account exists, a reset link has been sent.')
      return { success: true }
    } catch {
      toast.success('If an account exists, a reset link has been sent.')
      return { success: true }
    }
  }, [toast])

  const resetPassword = useCallback(async (token, password) => {
    try {
      await authService.resetPassword(token, password)
      toast.success('Password reset successful! Please log in with your new password.')
      return { success: true }
    } catch (err) {
      const message = err.response?.data?.error?.message || 'Password reset failed'
      toast.error(message)
      return { success: false, error: message }
    }
  }, [toast])

  const value = {
    user,
    tokens,
    isAuthenticated: !!user && !!tokens,
    isLoading,
    login,
    logout,
    register,
    verifyEmail,
    forgotPassword,
    resetPassword,
    getAccessToken: useCallback(() => tokens?.accessToken, [tokens]),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

