import React, { useState } from 'react';
import { Box, Card, CardContent, TextField, Button, Typography, Link as MuiLink, Alert } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { loginSchema } from '../../validation/authSchema';
import { authService } from '../../services/adminService';

const Login = () => {
  const navigate = useNavigate();
  const [apiError, setApiError] = useState('');

  const { control, handleSubmit, formState: { errors, isValid, isSubmitting } } = useForm({
    resolver: yupResolver(loginSchema),
    mode: 'onChange',
    defaultValues: { email: '', password: '' }
  });

  const onSubmit = async (data) => {
    try {
      setApiError('');
      const result = await authService.login(data.email, data.password);
      // Store JWT token and admin profile
      localStorage.setItem('admin_token', result.token);
      localStorage.setItem('admin_user', JSON.stringify(result.admin));
      navigate('/');
    } catch (err) {
      setApiError(err.message || 'Login failed. Please check your credentials.');
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default' }}>
      <Card sx={{ maxWidth: 400, width: '100%', p: 2 }}>
        <CardContent>
          <Typography variant="h5" component="h1" gutterBottom align="center" fontWeight="bold" color="primary">
            Admin Login
          </Typography>
          {apiError && <Alert severity="error" sx={{ mb: 2 }}>{apiError}</Alert>}
          <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ mt: 3 }}>
            <Controller
              name="email"
              control={control}
              render={({ field }) => (
                <TextField {...field} fullWidth label="Email Address" variant="outlined" margin="normal" error={!!errors.email} helperText={errors.email?.message} />
              )}
            />
            <Controller
              name="password"
              control={control}
              render={({ field }) => (
                <TextField {...field} fullWidth label="Password" type="password" variant="outlined" margin="normal" error={!!errors.password} helperText={errors.password?.message} />
              )}
            />
            <Button fullWidth type="submit" variant="contained" color="primary" size="large" sx={{ mt: 3 }} disabled={!isValid || isSubmitting}>
              {isSubmitting ? 'Logging in...' : 'Login'}
            </Button>
            <Box sx={{ mt: 2, textAlign: 'center' }}>
              <MuiLink component={Link} to="/forgot-password" variant="body2">
                Forgot password?
              </MuiLink>
            </Box>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

export default Login;
