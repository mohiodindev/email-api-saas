import React, { useState, useEffect } from 'react';
import { Grid, Box, Card, CardContent, Typography, Avatar, CircularProgress, Alert, Chip } from '@mui/material';
import PageHeader from '../../components/PageHeader';
import StorageIcon from '@mui/icons-material/Storage';
import SpeedIcon from '@mui/icons-material/Speed';
import QueuePlayNextIcon from '@mui/icons-material/QueuePlayNext';
import MailIcon from '@mui/icons-material/Mail';
import RefreshIcon from '@mui/icons-material/Refresh';
import { systemService } from '../../services/adminService';

const getStatusColor = (status) => {
  if (status === 'healthy' || status === 'configured') return '#2e7d32';
  if (status === 'degraded') return '#ed6c02';
  if (status === 'unhealthy' || status === 'not_configured') return '#d32f2f';
  return '#757575';
};

const iconMap = {
  database: <StorageIcon />,
  redis: <SpeedIcon />,
  queue: <QueuePlayNextIcon />,
  smtp: <MailIcon />,
};

const SystemHealth = () => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHealth = async () => {
    try {
      setLoading(true);
      setError('');
      const result = await systemService.getHealth();
      setHealth(result);
    } catch (err) {
      setError(err.message || 'Failed to load system health');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchHealth(); }, []);

  if (loading && !health) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  const checks = health?.checks || {};
  const services = Object.entries(checks)
    .filter(([key]) => key !== 'stats')
    .map(([key, val]) => ({
      name: key.charAt(0).toUpperCase() + key.slice(1),
      key,
      status: val.status,
      latencyMs: val.latencyMs,
      counts: val.counts,
      extra: val,
    }));

  return (
    <Box>
      <PageHeader 
        title="System Health" 
        subtitle={`Overall: ${health?.status?.toUpperCase() || 'Unknown'} — ${health?.timestamp ? new Date(health.timestamp).toLocaleString() : ''}`}
        actionText="Refresh"
        onAction={fetchHealth}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      
      <Grid container spacing={3}>
        {services.map((service) => (
          <Grid item xs={12} sm={6} md={4} key={service.key}>
            <Card sx={{ height: '100%', borderTop: `4px solid ${getStatusColor(service.status)}` }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <Avatar sx={{ bgcolor: `${getStatusColor(service.status)}15`, color: getStatusColor(service.status), mr: 2 }}>
                    {iconMap[service.key] || <StorageIcon />}
                  </Avatar>
                  <Typography variant="h6">{service.name}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="body2" color="text.secondary">Status</Typography>
                  <Typography variant="button" sx={{ color: getStatusColor(service.status), fontWeight: 'bold' }}>
                    {service.status}
                  </Typography>
                </Box>
                {service.latencyMs !== undefined && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Latency</Typography>
                    <Typography variant="body2">{service.latencyMs}ms</Typography>
                  </Box>
                )}
                {service.counts && (
                  <Box sx={{ mt: 1, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                    {Object.entries(service.counts).map(([k, v]) => (
                      <Chip key={k} label={`${k}: ${v}`} size="small" variant="outlined" />
                    ))}
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>
        ))}

        {checks.stats && (
          <>
            <Grid item xs={12} sm={6} md={4}>
              <Card sx={{ borderTop: '4px solid #1976d2' }}>
                <CardContent>
                  <Typography variant="h6" gutterBottom>User Stats</Typography>
                  <Typography>Total: {checks.stats.users?.total_users}</Typography>
                  <Typography>Active: {checks.stats.users?.active_users}</Typography>
                  <Typography>Suspended: {checks.stats.users?.suspended_users}</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <Card sx={{ borderTop: '4px solid #ed6c02' }}>
                <CardContent>
                  <Typography variant="h6" gutterBottom>Email Stats</Typography>
                  <Typography>Total: {checks.stats.emails?.total_emails?.toLocaleString()}</Typography>
                  <Typography>Today: {checks.stats.emails?.emails_today?.toLocaleString()}</Typography>
                </CardContent>
              </Card>
            </Grid>
          </>
        )}
      </Grid>
    </Box>
  );
};

export default SystemHealth;
