import React, { useState, useEffect } from 'react';
import { Grid, Box, CircularProgress, Alert } from '@mui/material';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import EmailIcon from '@mui/icons-material/Email';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import SpeedIcon from '@mui/icons-material/Speed';

import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import { systemService } from '../../services/adminService';

const Dashboard = () => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true);
        const result = await systemService.getHealth();
        setHealth(result);
      } catch (err) {
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  if (loading) {
    return (
      <Box>
        <PageHeader title="Dashboard" subtitle="Overview of your system operations and metrics." />
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}><CircularProgress /></Box>
      </Box>
    );
  }

  const stats = health?.checks?.stats || {};
  const queue = health?.checks?.queue?.counts || {};
  const users = stats.users || {};
  const emails = stats.emails || {};

  return (
    <Box>
      <PageHeader title="Dashboard" subtitle="Overview of your system operations and metrics." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      
      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={4}>
          <StatCard title="Total Users" value={users.total_users?.toLocaleString() || '—'} icon={<PeopleAltIcon fontSize="large" />} color="#1976d2" />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <StatCard title="Active Users" value={users.active_users?.toLocaleString() || '—'} icon={<CheckCircleIcon fontSize="large" />} color="#2e7d32" />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <StatCard title="Emails Sent Today" value={emails.emails_today?.toLocaleString() || '—'} icon={<EmailIcon fontSize="large" />} color="#ed6c02" />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <StatCard title="Total Emails" value={emails.total_emails?.toLocaleString() || '—'} icon={<EmailIcon fontSize="large" />} color="#0288d1" />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <StatCard title="Queue Waiting" value={queue.waiting?.toLocaleString() || '0'} icon={<PendingActionsIcon fontSize="large" />} color="#9c27b0" />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <StatCard title="System Status" value={health?.status?.toUpperCase() || '—'} icon={<SpeedIcon fontSize="large" />} color={health?.status === 'healthy' ? '#2e7d32' : '#d32f2f'} />
        </Grid>
      </Grid>
    </Box>
  );
};

export default Dashboard;
