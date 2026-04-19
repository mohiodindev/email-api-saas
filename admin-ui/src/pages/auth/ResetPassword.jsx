import React, { useState } from 'react';
import { Box, Card, CardContent, TextField, Button, Typography, Link as MuiLink } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { resetPasswordSchema } from '../../validation/authSchema';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';

const ResetPassword = () => {
  const navigate = useNavigate();
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const { control, handleSubmit, formState: { errors, isValid, isSubmitting } } = useForm({
    resolver: yupResolver(resetPasswordSchema),
    mode: 'onChange',
    defaultValues: {
      password: '',
      confirmPassword: ''
    }
  });

  const onSubmit = async (data) => {
    await new Promise(resolve => setTimeout(resolve, 800));
    setSnackbar({ open: true, message: 'Password reset successfully', severity: 'success' });
    setTimeout(() => navigate('/login'), 1500);
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default' }}>
      <Card sx={{ maxWidth: 400, width: '100%', p: 2 }}>
        <CardContent>
          <Typography variant="h5" component="h1" gutterBottom align="center" fontWeight="bold" color="primary">
            Reset Password
          </Typography>
          <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ mt: 3 }}>
            <Controller
              name="password"
              control={control}
              render={({ field }) => (
                <TextField {...field} fullWidth label="New Password" type="password" variant="outlined" margin="normal" error={!!errors.password} helperText={errors.password?.message} />
              )}
            />
            <Controller
              name="confirmPassword"
              control={control}
              render={({ field }) => (
                <TextField {...field} fullWidth label="Confirm Password" type="password" variant="outlined" margin="normal" error={!!errors.confirmPassword} helperText={errors.confirmPassword?.message} />
              )}
            />
            <Button fullWidth type="submit" variant="contained" color="primary" size="large" sx={{ mt: 3 }} disabled={!isValid || isSubmitting}>
              {isSubmitting ? 'Resetting...' : 'Reset Password'}
            </Button>
            <Box sx={{ mt: 3, textAlign: 'center' }}>
              <MuiLink component={Link} to="/login" variant="body2">
                Back to Login
              </MuiLink>
            </Box>
          </Box>
        </CardContent>
      </Card>
      <SnackbarAlert {...snackbar} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} />
    </Box>
  );
};

export default ResetPassword;
