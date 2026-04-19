import { useEffect, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ErrorIcon from '@mui/icons-material/Error'
import { useAuth } from '../contexts/AuthContext'

const VerifyEmail = () => {
  const { token } = useParams()
  const [status, setStatus] = useState('verifying')
  const { verifyEmail } = useAuth()

  useEffect(() => {
    const doVerify = async () => {
      const result = await verifyEmail(token)
      setStatus(result.success ? 'success' : 'error')
    }
    
    if (token) {
      doVerify()
    } else {
      setStatus('error')
    }
  }, [token, verifyEmail])

  const renderContent = () => {
    switch (status) {
      case 'verifying':
        return (
          <>
            <CircularProgress sx={{ mb: 3 }} />
            <Typography variant="h4" fontWeight={700} gutterBottom>
              Verifying Email...
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Please wait while we verify your email address
            </Typography>
          </>
        )
      
      case 'success':
        return (
          <>
            <CheckCircleIcon color="success" sx={{ fontSize: 72, mb: 2 }} />
            <Typography variant="h4" fontWeight={700} gutterBottom>
              Email Verified!
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Your email has been verified successfully. You can now log in to your account.
            </Typography>
            <Button component={RouterLink} to="/login" variant="contained" fullWidth>
              Go to Login
            </Button>
          </>
        )
      
      case 'error':
        return (
          <>
            <ErrorIcon color="error" sx={{ fontSize: 72, mb: 2 }} />
            <Typography variant="h4" fontWeight={700} gutterBottom>
              Verification Failed
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              The verification link is invalid or has expired. Please request a new verification email.
            </Typography>
            <Button component={RouterLink} to="/login" variant="contained" fullWidth>
              Go to Login
            </Button>
          </>
        )
      
      default:
        return null
    }
  }

  return (
    <Card elevation={10} sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 3, sm: 5 }, textAlign: 'center' }}>
        {renderContent()}
      </CardContent>
    </Card>
  )
}

export default VerifyEmail
