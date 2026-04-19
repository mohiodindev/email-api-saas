import { useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import TextField from '@mui/material/TextField'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Divider from '@mui/material/Divider'
import Stack from '@mui/material/Stack'
import SendIcon from '@mui/icons-material/Send'
import { useAuth } from '../contexts/AuthContext'

const Register = () => {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const { register } = useAuth()
  const navigate = useNavigate()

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
    
    setIsLoading(true)
    const result = await register(name, email, password)
    setIsLoading(false)
    
    if (result.success) {
      navigate('/login')
    }
  }

  return (
    <Card elevation={10} sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
        <Stack spacing={1} alignItems="center" sx={{ mb: 4 }}>
          <Box sx={{
            width: 56, height: 56, borderRadius: 2,
            bgcolor: 'primary.lighter', display: 'flex',
            alignItems: 'center', justifyContent: 'center', mb: 1,
          }}>
            <SendIcon color="primary" fontSize="large" />
          </Box>
          <Typography variant="h4" fontWeight={700}>Create Account</Typography>
          <Typography variant="body2" color="text.secondary">
            Start sending emails with Email API
          </Typography>
        </Stack>

        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2.5}>
            <TextField
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
              placeholder="John Doe"
            />

            <TextField
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
            />

            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              error={!!errors.password}
              helperText={errors.password || 'Must be 8+ characters with uppercase, lowercase, and number'}
            />

            <TextField
              label="Confirm Password"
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
              {isLoading ? 'Creating account...' : 'Create Account'}
            </Button>
          </Stack>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Typography variant="body2" color="text.secondary" textAlign="center">
          Already have an account?{' '}
          <Link component={RouterLink} to="/login" fontWeight={600} underline="hover">
            Sign in
          </Link>
        </Typography>
      </CardContent>
    </Card>
  )
}

export default Register
