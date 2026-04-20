import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Typography, Card, CardContent, Grid, Chip,
  CircularProgress, Alert, Divider, IconButton, Tooltip, Paper,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { getEmail } from '../services/api';

const STATUS_COLORS = {
  delivered: 'success',
  sent: 'info',
  queued: 'warning',
  failed: 'error',
  bounced: 'error',
  pending: 'default',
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

export default function EmailDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchEmail = async () => {
      setLoading(true);
      try {
        const res = await getEmail(id);
        setEmail(res.data.data);
      } catch (err) {
        setError(err.response?.data?.error?.message || 'Failed to load email');
      } finally {
        setLoading(false);
      }
    };
    fetchEmail();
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
        <Tooltip title="Back to Emails">
          <IconButton onClick={() => navigate('/emails')}>
            <ArrowBackIcon />
          </IconButton>
        </Tooltip>
        <Typography variant="h4">Email Details</Typography>
        <Chip
          color={STATUS_COLORS[email.status] || 'default'}
          label={email.status}
        />
      </Box>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Message Info</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="ID" value={email.id} mono />
              <InfoRow label="Message ID" value={email.message_id} mono />
              <InfoRow label="Subject" value={email.subject} />
              <InfoRow label="From" value={email.from_email} />
              <InfoRow label="To" value={email.to_email || email.recipient} />
              <InfoRow label="Reply-To" value={email.reply_to} />
              <InfoRow label="Created" value={new Date(email.created_at).toLocaleString()} />
              <InfoRow label="Updated" value={new Date(email.updated_at).toLocaleString()} />
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Delivery Info</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="Status" value={email.status} />
              <InfoRow label="Provider" value={email.provider} />
              <InfoRow label="Provider Message ID" value={email.provider_message_id} mono />
              <InfoRow label="Attempts" value={email.attempts} />
              <InfoRow label="Opened" value={email.opened_at ? new Date(email.opened_at).toLocaleString() : 'No'} />
              <InfoRow label="Clicked" value={email.clicked_at ? new Date(email.clicked_at).toLocaleString() : 'No'} />
              <InfoRow label="Bounced" value={email.bounced_at ? new Date(email.bounced_at).toLocaleString() : 'No'} />
              {email.error_message && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="subtitle2" color="error" gutterBottom>
                    Error
                  </Typography>
                  <Paper variant="outlined" sx={{ p: 2, bgcolor: 'error.50' }}>
                    <Typography variant="body2" sx={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
                      {email.error_message}
                    </Typography>
                  </Paper>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Sender Info</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="User ID" value={email.user_id} mono />
              <InfoRow label="User Email" value={email.user_email} />
              <InfoRow label="User Name" value={email.user_name} />
              <InfoRow label="API Key ID" value={email.api_key_id} mono />
              <InfoRow label="Domain" value={email.domain} />
            </CardContent>
          </Card>
        </Grid>

        {email.headers && Object.keys(email.headers).length > 0 && (
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>Custom Headers</Typography>
                <Divider sx={{ mb: 2 }} />
                {Object.entries(email.headers).map(([key, value]) => (
                  <InfoRow key={key} label={key} value={value} mono />
                ))}
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
