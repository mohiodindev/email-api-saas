import { useParams, useNavigate } from 'react-router-dom';
import { Box, Grid, Chip, CircularProgress, Alert, Paper, Typography } from '@mui/material';
import { getBounce } from '../services/api';
import useAdminDetail from '../hooks/useAdminDetail';
import DetailHeader from '../components/shared/DetailHeader';
import DetailCard from '../components/shared/DetailCard';
import InfoRow from '../components/shared/InfoRow';

const BOUNCE_COLORS = { hard: 'error', soft: 'warning', complaint: 'info' };

export default function BounceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: bounce, loading, error } = useAdminDetail(getBounce, id);

  if (loading) return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>;
  if (error) return <Alert severity="error">{error}</Alert>;

  return (
    <Box>
      <DetailHeader title="Bounce Details" backTo="Bounces" onBack={() => navigate('/bounces')}>
        <Chip color={BOUNCE_COLORS[bounce.bounce_type] || 'default'} label={bounce.bounce_type || 'unknown'} />
      </DetailHeader>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <DetailCard title="Bounce Info">
            <InfoRow label="ID" value={bounce.id} mono />
            <InfoRow label="Email" value={bounce.email || bounce.recipient_email} />
            <InfoRow label="Bounce Type" value={bounce.bounce_type} />
            <InfoRow label="Bounce Subtype" value={bounce.bounce_subtype} />
            <InfoRow label="Provider" value={bounce.provider} />
            <InfoRow label="Created" value={bounce.created_at ? new Date(bounce.created_at).toLocaleString() : null} />
          </DetailCard>
        </Grid>

        <Grid item xs={12} md={6}>
          <DetailCard title="Sender Info">
            <InfoRow label="User ID" value={bounce.user_id} mono />
            <InfoRow label="User Email" value={bounce.user_email} />
            <InfoRow label="User Name" value={bounce.user_name} />
            <InfoRow label="Email Log ID" value={bounce.email_log_id} mono />
          </DetailCard>
        </Grid>

        {(bounce.diagnostic_code || bounce.raw_payload) && (
          <Grid item xs={12}>
            <DetailCard title="Diagnostic Info">
              {bounce.diagnostic_code && <InfoRow label="Diagnostic Code" value={bounce.diagnostic_code} mono />}
              {bounce.raw_payload && (
                <>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 2, mb: 1 }}>Raw Payload</Typography>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="body2" sx={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>
                      {typeof bounce.raw_payload === 'string' ? bounce.raw_payload : JSON.stringify(bounce.raw_payload, null, 2)}
                    </Typography>
                  </Paper>
                </>
              )}
            </DetailCard>
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
