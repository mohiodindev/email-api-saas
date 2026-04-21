import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, Grid, Button,
  CircularProgress, Alert, Divider, Typography,
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { getProvider, suspendProvider, activateProvider, resetProviderFailures } from '../services/api';
import DetailHeader from '../components/shared/DetailHeader';
import InfoRow from '../components/shared/InfoRow';
import StatusChip from '../components/shared/StatusChip';

export default function ProviderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [provider, setProvider] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchProvider = async () => {
    setLoading(true);
    try {
      const res = await getProvider(id);
      setProvider(res.data.data);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load provider');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProvider(); }, [id]);

  const handleAction = async (action) => {
    setActionLoading(true);
    try {
      if (action === 'suspend') await suspendProvider(id);
      else if (action === 'activate') await activateProvider(id);
      else if (action === 'reset') await resetProviderFailures(id);
      fetchProvider();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>;
  if (error && !provider) return <Alert severity="error">{error}</Alert>;

  return (
    <Box>
      <DetailHeader title="Provider Details" backTo="Providers" onBack={() => navigate('/providers')} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6">Configuration</Typography>
                <StatusChip status={provider.status} size="medium" />
              </Box>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="ID" value={provider.id} />
              <InfoRow label="Name" value={provider.name} />
              <InfoRow label="Type" value={provider.type || provider.provider_type} />
              <InfoRow label="Priority" value={provider.priority} />
              <InfoRow label="Created" value={provider.created_at ? new Date(provider.created_at).toLocaleString() : null} />
              <InfoRow label="Updated" value={provider.updated_at ? new Date(provider.updated_at).toLocaleString() : null} />
              <Box display="flex" gap={2} mt={3}>
                {provider.status === 'active' ? (
                  <Button variant="contained" color="error" startIcon={<BlockIcon />} onClick={() => handleAction('suspend')} disabled={actionLoading}>Suspend</Button>
                ) : (
                  <Button variant="contained" color="success" startIcon={<CheckCircleIcon />} onClick={() => handleAction('activate')} disabled={actionLoading}>Activate</Button>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Health</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="Failure Count" value={provider.failure_count ?? provider.failures ?? 0} />
              <InfoRow label="Max Failures" value={provider.max_failures} />
              <InfoRow label="Last Failure" value={provider.last_failure_at ? new Date(provider.last_failure_at).toLocaleString() : 'Never'} />
              <InfoRow label="Emails Sent" value={provider.emails_sent?.toLocaleString()} />
              <InfoRow label="Region" value={provider.region} />
              <Box mt={3}>
                <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={() => handleAction('reset')} disabled={actionLoading}>
                  Reset Failure Count
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
