import { useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import TextField from '@mui/material/TextField'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Divider from '@mui/material/Divider'
import Stack from '@mui/material/Stack'
import MailOutlineIcon from '@mui/icons-material/MarkEmailRead'
import { useAuth } from '../contexts/AuthContext'

const ForgotPassword = () => {
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const { forgotPassword } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    await forgotPassword(email)
    setIsLoading(false)
    setIsSubmitted(true)
  }

  if (isSubmitted) {
    return (
      <Card elevation={10} sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 3, sm: 5 }, textAlign: 'center' }}>
          <Box sx={{
            width: 72, height: 72, borderRadius: '50%',
            bgcolor: 'success.lighter', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            mx: 'auto', mb: 2,
          }}>
            <MailOutlineIcon color="success" sx={{ fontSize: 40 }} />
          </Box>
          <Typography variant="h4" fontWeight={700} gutterBottom>
            Check Your Email
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            If an account exists for <strong>{email}</strong>, you will receive a password reset link shortly.
          </Typography>
          <Button 
            component={RouterLink} 
            to="/login" 
            variant="contained"
            fullWidth
          >
            Back to Login
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card elevation={10} sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
        <Stack spacing={1} alignItems="center" sx={{ mb: 4 }}>
          <Typography variant="h4" fontWeight={700}>Forgot Password?</Typography>
          <Typography variant="body2" color="text.secondary" textAlign="center">
            Enter your email and we'll send you a reset link
          </Typography>
        </Stack>

        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2.5}>
            <TextField
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
              placeholder="you@example.com"
            />

            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={isLoading}
              sx={{ py: 1.5 }}
            >
              {isLoading ? 'Sending...' : 'Send Reset Link'}
            </Button>
          </Stack>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Typography variant="body2" color="text.secondary" textAlign="center">
          Remember your password?{' '}
          <Link component={RouterLink} to="/login" fontWeight={600} underline="hover">
            Sign in
          </Link>
        </Typography>
      </CardContent>
    </Card>
  )
}

export default ForgotPassword
