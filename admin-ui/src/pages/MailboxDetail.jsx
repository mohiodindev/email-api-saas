import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Grid, Button, CircularProgress, Alert, TextField,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { getMailbox, suspendMailbox, activateMailbox, updateMailboxQuota } from '../services/api';
import useAdminDetail from '../hooks/useAdminDetail';
import DetailHeader from '../components/shared/DetailHeader';
import DetailCard from '../components/shared/DetailCard';
import InfoRow from '../components/shared/InfoRow';
import SuspendActivateActions from '../components/shared/SuspendActivateActions';

export default function MailboxDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: mailbox, loading, error, actionLoading, executeAction } = useAdminDetail(getMailbox, id);
  const [quotaDialog, setQuotaDialog] = useState(false);
  const [quotaValue, setQuotaValue] = useState('');

  const handleUpdateQuota = async () => {
    const mb = parseInt(quotaValue, 10);
    if (!mb || mb <= 0) return;
    await executeAction(updateMailboxQuota, id, mb);
    setQuotaDialog(false);
  };

  if (loading) return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>;
  if (error && !mailbox) return <Alert severity="error">{error}</Alert>;

  return (
    <Box>
      <DetailHeader title="Mailbox Details" backTo="Mailboxes" onBack={() => navigate('/mailboxes')} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <DetailCard title="Details" status={mailbox.status}>
            <InfoRow label="ID" value={mailbox.id} />
            <InfoRow label="Email" value={mailbox.email || mailbox.address} />
            <InfoRow label="Domain" value={mailbox.domain || mailbox.domain_name} />
            <InfoRow label="Created" value={mailbox.created_at ? new Date(mailbox.created_at).toLocaleString() : null} />
            <InfoRow label="Updated" value={mailbox.updated_at ? new Date(mailbox.updated_at).toLocaleString() : null} />
            <SuspendActivateActions
              status={mailbox.status}
              onSuspend={() => executeAction(suspendMailbox, id)}
              onActivate={() => executeAction(activateMailbox, id)}
              disabled={actionLoading}
            />
          </DetailCard>
        </Grid>

        <Grid item xs={12} md={6}>
          <DetailCard title="Quota & Usage">
            <InfoRow label="Quota" value={mailbox.quota_mb != null ? `${mailbox.quota_mb} MB` : 'Unlimited'} />
            <InfoRow label="Used" value={mailbox.used_mb != null ? `${mailbox.used_mb} MB` : '0 MB'} />
            <InfoRow label="User" value={mailbox.user_email || mailbox.user_name} />
            <InfoRow label="User ID" value={mailbox.user_id} />
            <Box mt={3}>
              <Button variant="outlined" startIcon={<EditIcon />} onClick={() => { setQuotaValue(mailbox.quota_mb?.toString() || ''); setQuotaDialog(true); }}>
                Update Quota
              </Button>
            </Box>
          </DetailCard>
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
