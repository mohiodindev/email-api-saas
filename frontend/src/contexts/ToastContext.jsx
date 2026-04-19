import { createContext, useContext, useState, useCallback, useMemo } from 'react'
import Snackbar from '@mui/material/Snackbar'
import Alert from '@mui/material/Alert'
import Stack from '@mui/material/Stack'

const ToastContext = createContext(null)

export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return context
}

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([])

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const addToast = useCallback((message, severity = 'info', duration = 5000) => {
    const id = Date.now() + Math.random()
    const toast = { id, message, severity, duration }
    
    setToasts(prev => [...prev, toast])
    
    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id))
      }, duration)
    }
    
    return id
  }, [])

  const success = useCallback((message, duration) => addToast(message, 'success', duration), [addToast])
  const error = useCallback((message, duration) => addToast(message, 'error', duration), [addToast])
  const warning = useCallback((message, duration) => addToast(message, 'warning', duration), [addToast])
  const info = useCallback((message, duration) => addToast(message, 'info', duration), [addToast])

  const value = useMemo(() => ({ 
    success, error, warning, info, removeToast 
  }), [success, error, warning, info, removeToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Stack 
        spacing={1} 
        sx={{ 
          position: 'fixed', 
          top: 24, 
          right: 24, 
          zIndex: 9999,
          maxWidth: 400,
        }}
      >
        {toasts.map(toast => (
          <Snackbar
            key={toast.id}
            open={true}
            anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
            sx={{ position: 'static', transform: 'none !important' }}
          >
            <Alert
              severity={toast.severity}
              variant="filled"
              onClose={() => removeToast(toast.id)}
              sx={{ width: '100%', minWidth: 300, boxShadow: 3 }}
            >
              {toast.message}
            </Alert>
          </Snackbar>
        ))}
      </Stack>
    </ToastContext.Provider>
  )
}

