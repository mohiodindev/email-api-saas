import { useState } from 'react'
import { Link as RouterLink, useSearchParams, useNavigate } from 'react-router-dom'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import TextField from '@mui/material/TextField'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Divider from '@mui/material/Divider'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import { useAuth } from '../contexts/AuthContext'

const ResetPassword = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const navigate = useNavigate()
  
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [errors, setErrors] = useState({})
  const { resetPassword } = useAuth()

  const validateForm = () => {
    const newErrors = {}
    
    if (password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters'
    }
    if (!/[A-Z]/.test(password)) {
      newErrors.password = 'Password must contain at least one uppercase letter'
    }
    if (!/[a-z]/.test(password)) {
      newErrors.password = 'Password must contain at least one lowercase letter'
    }
    if (!/[0-9]/.test(password)) {
      newErrors.password = 'Password must contain at least one number'
    }
    if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match'
    }
    
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!validateForm()) return
    if (!token) {
      setErrors({ password: 'Invalid or missing reset token' })
      return
    }
    
    setIsLoading(true)
    const result = await resetPassword(token, password)
    setIsLoading(false)
    
    if (result.success) {
      setIsSuccess(true)
      setTimeout(() => navigate('/login'), 2000)
    }
  }

  if (isSuccess) {
    return (
      <Card elevation={10} sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 3, sm: 5 }, textAlign: 'center' }}>
          <CheckCircleIcon color="success" sx={{ fontSize: 72, mb: 2 }} />
          <Typography variant="h4" fontWeight={700} gutterBottom>
            Password Reset!
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Your password has been reset successfully. Redirecting to login...
          </Typography>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card elevation={10} sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
        <Stack spacing={1} alignItems="center" sx={{ mb: 4 }}>
          <Typography variant="h4" fontWeight={700}>Reset Password</Typography>
          <Typography variant="body2" color="text.secondary">
            Create a new password for your account
          </Typography>
        </Stack>

        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2.5}>
            <TextField
              label="New Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
              error={!!errors.password}
              helperText={errors.password}
            />

            <TextField
              label="Confirm New Password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              error={!!errors.confirmPassword}
              helperText={errors.confirmPassword}
            />

            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={isLoading}
              sx={{ py: 1.5 }}
            >
              {isLoading ? 'Resetting...' : 'Reset Password'}
            </Button>
          </Stack>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Typography variant="body2" color="text.secondary" textAlign="center">
          <Link component={RouterLink} to="/login" fontWeight={600} underline="hover">
            Back to Login
          </Link>
        </Typography>
      </CardContent>
    </Card>
  )
}

export default ResetPassword
