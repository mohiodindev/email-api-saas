import { useParams, useNavigate } from 'react-router-dom';
import { Box, Grid, Button, CircularProgress, Alert } from '@mui/material';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { getProvider, suspendProvider, activateProvider, resetProviderFailures } from '../services/api';
import useAdminDetail from '../hooks/useAdminDetail';
import DetailHeader from '../components/shared/DetailHeader';
import DetailCard from '../components/shared/DetailCard';
import InfoRow from '../components/shared/InfoRow';
import SuspendActivateActions from '../components/shared/SuspendActivateActions';

export default function ProviderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: provider, loading, error, actionLoading, executeAction } = useAdminDetail(getProvider, id);

  if (loading) return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>;
  if (error && !provider) return <Alert severity="error">{error}</Alert>;

  return (
    <Box>
      <DetailHeader title="Provider Details" backTo="Providers" onBack={() => navigate('/providers')} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <DetailCard title="Configuration" status={provider.status}>
            <InfoRow label="ID" value={provider.id} />
            <InfoRow label="Name" value={provider.name} />
            <InfoRow label="Type" value={provider.type || provider.provider_type} />
            <InfoRow label="Priority" value={provider.priority} />
            <InfoRow label="Created" value={provider.created_at ? new Date(provider.created_at).toLocaleString() : null} />
            <InfoRow label="Updated" value={provider.updated_at ? new Date(provider.updated_at).toLocaleString() : null} />
            <SuspendActivateActions
              status={provider.status}
              onSuspend={() => executeAction(suspendProvider, id)}
              onActivate={() => executeAction(activateProvider, id)}
              disabled={actionLoading}
            />
          </DetailCard>
        </Grid>

        <Grid item xs={12} md={6}>
          <DetailCard title="Health">
            <InfoRow label="Failure Count" value={provider.failure_count ?? provider.failures ?? 0} />
            <InfoRow label="Max Failures" value={provider.max_failures} />
            <InfoRow label="Last Failure" value={provider.last_failure_at ? new Date(provider.last_failure_at).toLocaleString() : 'Never'} />
            <InfoRow label="Emails Sent" value={provider.emails_sent?.toLocaleString()} />
            <InfoRow label="Region" value={provider.region} />
            <Box mt={3}>
              <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={() => executeAction(resetProviderFailures, id)} disabled={actionLoading}>
                Reset Failure Count
              </Button>
            </Box>
          </DetailCard>
        </Grid>
      </Grid>
    </Box>
  );
}
