import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, Grid, Button,
  CircularProgress, Alert, Divider, TextField,
  Dialog, DialogTitle, DialogContent, DialogActions, Typography,
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EditIcon from '@mui/icons-material/Edit';
import { getMailbox, suspendMailbox, activateMailbox, updateMailboxQuota } from '../services/api';
import DetailHeader from '../components/shared/DetailHeader';
import InfoRow from '../components/shared/InfoRow';
import StatusChip from '../components/shared/StatusChip';

export default function MailboxDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [mailbox, setMailbox] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [quotaDialog, setQuotaDialog] = useState(false);
  const [quotaValue, setQuotaValue] = useState('');

  const fetchMailbox = async () => {
    setLoading(true);
    try {
      const res = await getMailbox(id);
      setMailbox(res.data.data);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load mailbox');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMailbox(); }, [id]);

  const handleAction = async (action) => {
    setActionLoading(true);
    try {
      if (action === 'suspend') await suspendMailbox(id);
      else await activateMailbox(id);
      fetchMailbox();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateQuota = async () => {
    const mb = parseInt(quotaValue, 10);
    if (!mb || mb <= 0) return;
    setActionLoading(true);
    try {
      await updateMailboxQuota(id, mb);
      setQuotaDialog(false);
      fetchMailbox();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to update quota');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>;
  if (error && !mailbox) return <Alert severity="error">{error}</Alert>;

  return (
    <Box>
      <DetailHeader title="Mailbox Details" backTo="Mailboxes" onBack={() => navigate('/mailboxes')} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6">Details</Typography>
                <StatusChip status={mailbox.status} size="medium" />
              </Box>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="ID" value={mailbox.id} />
              <InfoRow label="Email" value={mailbox.email || mailbox.address} />
              <InfoRow label="Domain" value={mailbox.domain || mailbox.domain_name} />
              <InfoRow label="Created" value={mailbox.created_at ? new Date(mailbox.created_at).toLocaleString() : null} />
              <InfoRow label="Updated" value={mailbox.updated_at ? new Date(mailbox.updated_at).toLocaleString() : null} />
              <Box display="flex" gap={2} mt={3}>
                {mailbox.status === 'active' ? (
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
              <Typography variant="h6" gutterBottom>Quota & Usage</Typography>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="Quota" value={mailbox.quota_mb != null ? `${mailbox.quota_mb} MB` : 'Unlimited'} />
              <InfoRow label="Used" value={mailbox.used_mb != null ? `${mailbox.used_mb} MB` : '0 MB'} />
              <InfoRow label="User" value={mailbox.user_email || mailbox.user_name} />
              <InfoRow label="User ID" value={mailbox.user_id} />
              <Box mt={3}>
                <Button variant="outlined" startIcon={<EditIcon />} onClick={() => { setQuotaValue(mailbox.quota_mb?.toString() || ''); setQuotaDialog(true); }}>
                  Update Quota
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={quotaDialog} onClose={() => setQuotaDialog(false)}>
        <DialogTitle>Update Mailbox Quota</DialogTitle>
        <DialogContent>
          <TextField fullWidth label="Quota (MB)" type="number" value={quotaValue} onChange={(e) => setQuotaValue(e.target.value)} sx={{ mt: 2 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQuotaDialog(false)} disabled={actionLoading}>Cancel</Button>
          <Button onClick={handleUpdateQuota} variant="contained" disabled={actionLoading}>
            {actionLoading ? <CircularProgress size={20} /> : 'Update'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
