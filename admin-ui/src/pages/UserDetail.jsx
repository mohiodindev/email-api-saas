import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Typography, Card, CardContent, Grid, Chip, Button,
  CircularProgress, Alert, Divider, IconButton, Tooltip,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { getUser, suspendUser, activateUser } from '../services/api';

function InfoRow({ label, value }) {
  return (
    <Box display="flex" justifyContent="space-between" py={1}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" fontWeight={500}>{value || '—'}</Typography>
    </Box>
  );
}

export default function UserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchUser = async () => {
    setLoading(true);
    try {
      const res = await getUser(id);
      setUser(res.data.data);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load user');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
  }, [id]);

  const handleAction = async (action) => {
    setActionLoading(true);
    try {
      if (action === 'suspend') {
        await suspendUser(id);
      } else {
        await activateUser(id);
      }
      fetchUser();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" py={8}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  const getStatusChip = (status) => {
    const map = {
      active: { color: 'success', label: 'Active' },
      suspended: { color: 'error', label: 'Suspended' },
      pending: { color: 'warning', label: 'Pending' },
    };
    const cfg = map[status] || { color: 'default', label: status };
    return <Chip color={cfg.color} label={cfg.label} />;
  };

  return (
    <Box>
      <Box display="flex" alignItems="center" gap={2} mb={3}>
        <Tooltip title="Back to Users">
          <IconButton onClick={() => navigate('/users')}>
            <ArrowBackIcon />
          </IconButton>
        </Tooltip>
        <Typography variant="h4">User Details</Typography>
      </Box>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6">Profile</Typography>
                {getStatusChip(user.status)}
              </Box>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="ID" value={user.id} />
              <InfoRow label="Name" value={user.name} />
              <InfoRow label="Email" value={user.email} />
              <InfoRow label="Created" value={new Date(user.created_at).toLocaleString()} />
              <InfoRow label="Updated" value={new Date(user.updated_at).toLocaleString()} />

              <Box display="flex" gap={2} mt={3}>
                {user.status === 'active' ? (
                  <Button
                    variant="contained"
                    color="error"
                    startIcon={<BlockIcon />}
                    onClick={() => handleAction('suspend')}
                    disabled={actionLoading}
                  >
                    Suspend
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    color="success"
                    startIcon={<CheckCircleIcon />}
                    onClick={() => handleAction('activate')}
                    disabled={actionLoading}
                  >
                    Activate
                  </Button>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Plan & Usage</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="Plan" value={user.plan_name || 'Free'} />
              <InfoRow label="Plan Expires" value={user.plan_expires_at ? new Date(user.plan_expires_at).toLocaleDateString() : 'N/A'} />
              <InfoRow label="Emails Sent" value={user.emails_sent?.toLocaleString()} />
              <InfoRow label="Email Limit" value={user.email_limit?.toLocaleString() || 'Unlimited'} />
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
