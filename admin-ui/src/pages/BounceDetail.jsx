import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Typography, Card, CardContent, Grid, Chip,
  CircularProgress, Alert, Divider, IconButton, Tooltip, Paper,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { getBounce } from '../services/api';

const BOUNCE_COLORS = {
  hard: 'error',
  soft: 'warning',
  complaint: 'info',
};

function InfoRow({ label, value, mono }) {
  return (
    <Box display="flex" justifyContent="space-between" py={1}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography
        variant="body2"
        fontWeight={500}
        sx={mono ? { fontFamily: 'monospace', fontSize: '0.8rem' } : {}}
      >
        {value || '—'}
      </Typography>
    </Box>
  );
}

export default function BounceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bounce, setBounce] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchBounce = async () => {
      setLoading(true);
      try {
        const res = await getBounce(id);
        setBounce(res.data.data);
      } catch (err) {
        setError(err.response?.data?.error?.message || 'Failed to load bounce event');
      } finally {
        setLoading(false);
      }
    };
    fetchBounce();
  }, [id]);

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

  return (
    <Box>
      <Box display="flex" alignItems="center" gap={2} mb={3}>
        <Tooltip title="Back to Bounces">
          <IconButton onClick={() => navigate('/bounces')}>
            <ArrowBackIcon />
          </IconButton>
        </Tooltip>
        <Typography variant="h4">Bounce Details</Typography>
        <Chip
          color={BOUNCE_COLORS[bounce.bounce_type] || 'default'}
          label={bounce.bounce_type || 'unknown'}
        />
      </Box>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Bounce Info</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="ID" value={bounce.id} mono />
              <InfoRow label="Email" value={bounce.email || bounce.recipient_email} />
              <InfoRow label="Bounce Type" value={bounce.bounce_type} />
              <InfoRow label="Bounce Subtype" value={bounce.bounce_subtype} />
              <InfoRow label="Provider" value={bounce.provider} />
              <InfoRow label="Created" value={bounce.created_at ? new Date(bounce.created_at).toLocaleString() : null} />
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Sender Info</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="User ID" value={bounce.user_id} mono />
              <InfoRow label="User Email" value={bounce.user_email} />
              <InfoRow label="User Name" value={bounce.user_name} />
              <InfoRow label="Email Log ID" value={bounce.email_log_id} mono />
            </CardContent>
          </Card>
        </Grid>

        {(bounce.diagnostic_code || bounce.raw_payload) && (
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>Diagnostic Info</Typography>
                <Divider sx={{ mb: 2 }} />
                {bounce.diagnostic_code && (
                  <InfoRow label="Diagnostic Code" value={bounce.diagnostic_code} mono />
                )}
                {bounce.raw_payload && (
                  <>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 2, mb: 1 }}>
                      Raw Payload
                    </Typography>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                      <Typography variant="body2" sx={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>
                        {typeof bounce.raw_payload === 'string'
                          ? bounce.raw_payload
                          : JSON.stringify(bounce.raw_payload, null, 2)}
                      </Typography>
                    </Paper>
                  </>
                )}
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
