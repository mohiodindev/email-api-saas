import React, { useState } from 'react';
import { Box, Card, CardContent, Grid, TextField, Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import PageHeader from '../../components/PageHeader';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { planSchema } from '../../validation/planSchema';

const PlanEditor = () => {
  const navigate = useNavigate();
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const { control, handleSubmit, formState: { errors, isSubmitting, isValid } } = useForm({
    resolver: yupResolver(planSchema),
    mode: 'onChange',
    defaultValues: {
      name: 'Pro',
      display_name: 'Pro Tier',
      daily_email_limit: 10000,
      monthly_email_limit: 300000,
      domain_limit: 5,
      api_key_limit: 10,
      price: 29
    }
  });

  const onSubmit = (data) => {
    // Simulate backend submission
    return new Promise((resolve) => {
      setTimeout(() => {
        setSnackbar({ open: true, message: 'Plan updated successfully', severity: 'success' });
        setTimeout(() => navigate('/plans'), 1500);
        resolve();
      }, 500);
    });
  };

  return (
    <Box>
      <PageHeader 
        title="Edit Plan" 
        subtitle="Modify plan limits and features."
      />
      <Card>
        <CardContent sx={{ p: 4 }}>
          <form onSubmit={handleSubmit(onSubmit)}>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="name"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="Internal Name" error={!!errors.name} helperText={errors.name?.message} />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="display_name"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="Display Name" error={!!errors.display_name} helperText={errors.display_name?.message} />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="daily_email_limit"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="Daily Email Limit" type="number" error={!!errors.daily_email_limit} helperText={errors.daily_email_limit?.message} />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="monthly_email_limit"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="Monthly Email Limit" type="number" error={!!errors.monthly_email_limit} helperText={errors.monthly_email_limit?.message} />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="domain_limit"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="Domain Limit" type="number" error={!!errors.domain_limit} helperText={errors.domain_limit?.message} />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="api_key_limit"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="API Key Limit" type="number" error={!!errors.api_key_limit} helperText={errors.api_key_limit?.message} />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="price"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="Price ($)" type="number" error={!!errors.price} helperText={errors.price?.message} />
                  )}
                />
              </Grid>
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
                  <Button type="submit" variant="contained" color="primary" disabled={!isValid || isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save Changes'}
                  </Button>
                  <Button variant="outlined" color="secondary" onClick={() => navigate('/plans')} disabled={isSubmitting}>
                    Cancel
                  </Button>
                </Box>
              </Grid>
            </Grid>
          </form>
        </CardContent>
      </Card>
      <SnackbarAlert {...snackbar} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} />
    </Box>
  );
};

export default PlanEditor;
