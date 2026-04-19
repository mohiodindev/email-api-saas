import React, { useState } from 'react';
import { Box, Card, CardContent, TextField, Button, Typography, Link as MuiLink } from '@mui/material';
import { Link } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { forgotPasswordSchema } from '../../validation/authSchema';

const ForgotPassword = () => {
  const [submitted, setSubmitted] = useState(false);

  const { control, handleSubmit, formState: { errors, isValid, isSubmitting } } = useForm({
    resolver: yupResolver(forgotPasswordSchema),
    mode: 'onChange',
    defaultValues: {
      email: ''
    }
  });

  const onSubmit = async (data) => {
    await new Promise(resolve => setTimeout(resolve, 800));
    setSubmitted(true);
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default' }}>
      <Card sx={{ maxWidth: 400, width: '100%', p: 2 }}>
        <CardContent>
          <Typography variant="h5" component="h1" gutterBottom align="center" fontWeight="bold" color="primary">
            Forgot Password
          </Typography>
          {!submitted ? (
            <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ mt: 3 }}>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Enter your email address and we'll send you a link to reset your password.
              </Typography>
              <Controller
                name="email"
                control={control}
                render={({ field }) => (
                  <TextField {...field} fullWidth label="Email Address" variant="outlined" margin="normal" error={!!errors.email} helperText={errors.email?.message} />
                )}
              />
              <Button fullWidth type="submit" variant="contained" color="primary" size="large" sx={{ mt: 3 }} disabled={!isValid || isSubmitting}>
                {isSubmitting ? 'Sending...' : 'Send Reset Link'}
              </Button>
            </Box>
          ) : (
            <Box sx={{ mt: 3, textAlign: 'center' }}>
              <Typography variant="body1" color="success.main" gutterBottom>
                If an account matches that email, a reset link has been sent.
              </Typography>
            </Box>
          )}
          <Box sx={{ mt: 3, textAlign: 'center' }}>
            <MuiLink component={Link} to="/login" variant="body2">
              Back to Login
            </MuiLink>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

export default ForgotPassword;
