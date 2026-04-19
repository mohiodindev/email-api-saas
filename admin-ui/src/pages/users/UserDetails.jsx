import React, { useState, useEffect } from 'react';
import { Box, Card, CardContent, Typography, Button, Grid, Divider, Chip, CircularProgress, Alert } from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import { userService } from '../../services/adminService';

const UserDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchUser = async () => {
      try {
        setLoading(true);
        const result = await userService.getById(id);
        setUser(result);
      } catch (err) {
        setError(err.message || 'Failed to load user details');
      } finally {
        setLoading(false);
      }
    };
    fetchUser();
  }, [id]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box>
        <PageHeader title="User Details" subtitle="" actionText="Back to Users" onAction={() => navigate('/users')} />
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader 
        title={`User: ${user.name || user.email}`} 
        subtitle="Detailed view of user activity, limits, and configuration."
        actionText="Back to Users"
        onAction={() => navigate('/users')}
      />
      
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h6" gutterBottom>Profile Information</Typography>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" color="text.secondary">Name</Typography>
              <Typography variant="body1">{user.name || '—'}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" color="text.secondary">Email</Typography>
              <Typography variant="body1">{user.email}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" color="text.secondary">Status</Typography>
              <Chip label={user.is_active ? 'Active' : 'Suspended'} size="small" color={user.is_active ? 'success' : 'error'} variant="outlined" />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" color="text.secondary">Email Verified</Typography>
              <Chip label={user.email_verified ? 'Verified' : 'Unverified'} size="small" color={user.email_verified ? 'success' : 'warning'} variant="outlined" />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" color="text.secondary">Last Login</Typography>
              <Typography variant="body1">{user.last_login_at ? new Date(user.last_login_at).toLocaleString() : 'Never'}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" color="text.secondary">Created</Typography>
              <Typography variant="body1">{new Date(user.created_at).toLocaleString()}</Typography>
            </Grid>
          </Grid>
          
          <Divider sx={{ my: 4 }} />
          
          <Typography variant="h6" gutterBottom>Current Plan</Typography>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle2" color="text.secondary">Plan Name</Typography>
              <Typography variant="body1">{user.plan?.display_name || user.plan?.plan_name || 'No plan assigned'}</Typography>
            </Grid>
            {user.plan && (
              <>
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="text.secondary">Plan Expires</Typography>
                  <Typography variant="body1">{user.plan.plan_expires_at ? new Date(user.plan.plan_expires_at).toLocaleString() : 'No expiry'}</Typography>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Typography variant="subtitle2" color="text.secondary">Daily Email Limit</Typography>
                  <Typography variant="body1">{user.plan.daily_email_limit?.toLocaleString()}</Typography>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Typography variant="subtitle2" color="text.secondary">Monthly Email Limit</Typography>
                  <Typography variant="body1">{user.plan.monthly_email_limit?.toLocaleString()}</Typography>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Typography variant="subtitle2" color="text.secondary">Domain Limit</Typography>
                  <Typography variant="body1">{user.plan.domain_limit}</Typography>
                </Grid>
              </>
            )}
          </Grid>

          <Divider sx={{ my: 4 }} />
          
          <Typography variant="h6" gutterBottom>Usage Statistics</Typography>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={4}>
              <Typography variant="subtitle2" color="text.secondary">Domains</Typography>
              <Typography variant="body1">{user.domain_count} / {user.plan?.domain_limit || '∞'}</Typography>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Typography variant="subtitle2" color="text.secondary">API Keys</Typography>
              <Typography variant="body1">{user.api_key_count} / {user.plan?.api_key_limit || '∞'}</Typography>
            </Grid>
            {user.email_stats && (
              <>
                <Grid item xs={12} sm={4}>
                  <Typography variant="subtitle2" color="text.secondary">Total Emails</Typography>
                  <Typography variant="body1">{user.email_stats.total?.toLocaleString()}</Typography>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Typography variant="subtitle2" color="text.secondary">Sent</Typography>
                  <Chip label={user.email_stats.sent} size="small" color="info" variant="outlined" />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Typography variant="subtitle2" color="text.secondary">Delivered</Typography>
                  <Chip label={user.email_stats.delivered} size="small" color="success" variant="outlined" />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Typography variant="subtitle2" color="text.secondary">Bounced</Typography>
                  <Chip label={user.email_stats.bounced} size="small" color="error" variant="outlined" />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Typography variant="subtitle2" color="text.secondary">Failed</Typography>
                  <Chip label={user.email_stats.failed} size="small" color="error" variant="outlined" />
                </Grid>
              </>
            )}
          </Grid>
        </CardContent>
      </Card>
    </Box>
  );
};

export default UserDetails;
