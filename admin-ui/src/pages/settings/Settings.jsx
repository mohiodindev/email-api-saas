import React, { useState } from 'react';
import { Box, Card, CardContent, Typography, TextField, Switch, FormControlLabel, Button, Divider, FormHelperText, FormControl } from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import PageHeader from '../../components/PageHeader';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { settingsSchema } from '../../validation/settingsSchema';

const Settings = () => {
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const { control, handleSubmit, formState: { errors, isValid, isSubmitting } } = useForm({
    resolver: yupResolver(settingsSchema),
    mode: 'onChange',
    defaultValues: {
      platform_name: 'Email API SaaS',
      support_email: 'support@saas.com',
      allow_registrations: true,
      require_verification: true,
      enable_smart_routing: true,
      default_retry_attempts: 3
    }
  });

  const onSubmit = async (data) => {
    await new Promise(resolve => setTimeout(resolve, 500));
    setSnackbar({ open: true, message: 'Settings saved successfully', severity: 'success' });
  };

  return (
    <Box>
      <PageHeader 
        title="System Settings" 
        subtitle="Global platform configuration."
      />
      
      <Card sx={{ mb: 4 }}>
        <CardContent sx={{ p: 4 }}>
          <form onSubmit={handleSubmit(onSubmit)}>
            <Typography variant="h6" gutterBottom>General Settings</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, maxWidth: 600, mt: 2 }}>
              <Controller
                name="platform_name"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="Platform Name" fullWidth error={!!errors.platform_name} helperText={errors.platform_name?.message} />
                )}
              />
              <Controller
                name="support_email"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="Support Email" fullWidth error={!!errors.support_email} helperText={errors.support_email?.message} />
                )}
              />
              <Controller
                name="allow_registrations"
                control={control}
                render={({ field }) => (
                  <FormControlLabel control={<Switch {...field} checked={field.value} />} label="Allow new user registrations" />
                )}
              />
              <Controller
                name="require_verification"
                control={control}
                render={({ field }) => (
                  <FormControlLabel control={<Switch {...field} checked={field.value} />} label="Require email verification" />
                )}
              />
            </Box>
            
            <Divider sx={{ my: 4 }} />
            
            <Typography variant="h6" gutterBottom>Email Routing Strategy</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, maxWidth: 600, mt: 2 }}>
              <Controller
                name="enable_smart_routing"
                control={control}
                render={({ field }) => (
                  <FormControlLabel control={<Switch {...field} checked={field.value} />} label="Enable smart routing (fallback on bounce)" />
                )}
              />
              <Controller
                name="default_retry_attempts"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="Default Retry Attempts" type="number" fullWidth error={!!errors.default_retry_attempts} helperText={errors.default_retry_attempts?.message} />
                )}
              />
            </Box>

            <Box sx={{ mt: 4 }}>
              <Button type="submit" variant="contained" color="primary" disabled={!isValid || isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Settings'}
              </Button>
            </Box>
          </form>
        </CardContent>
      </Card>
      
      <SnackbarAlert {...snackbar} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} />
    </Box>
  );
};

export default Settings;
