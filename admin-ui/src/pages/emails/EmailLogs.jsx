import React, { useState, useEffect, useCallback } from 'react';
import { Box, Chip, IconButton, Dialog, DialogTitle, DialogContent, Typography, Grid, Alert } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import { emailService } from '../../services/adminService';

const getStatusColor = (status) => {
  switch (status) {
    case 'delivered': return 'success';
    case 'sent': return 'info';
    case 'bounced': return 'error';
    case 'failed': return 'error';
    case 'queued': return 'warning';
    default: return 'default';
  }
};

const EmailDetailsDialog = ({ email, open, onClose }) => {
  if (!email) return null;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Email Details - {email.id?.substring(0, 8)}...</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">From</Typography>
            <Typography variant="body1" gutterBottom>{email.from_email}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">To</Typography>
            <Typography variant="body1" gutterBottom>{email.to_email}</Typography>
          </Grid>
          <Grid item xs={12}>
            <Typography variant="subtitle2" color="text.secondary">Subject</Typography>
            <Typography variant="body1" gutterBottom>{email.subject}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Domain</Typography>
            <Typography variant="body1" gutterBottom>{email.domain_name}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Status</Typography>
            <Chip label={email.status} size="small" color={getStatusColor(email.status)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Message ID</Typography>
            <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{email.message_id || '—'}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">User</Typography>
            <Typography variant="body1" gutterBottom>{email.user_email}</Typography>
          </Grid>
          {email.error_message && (
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary">Error</Typography>
              <Typography variant="body2" color="error.main">{email.error_message}</Typography>
            </Grid>
          )}
          <Grid item xs={12}>
            <Typography variant="subtitle2" color="text.secondary">Created</Typography>
            <Typography variant="body1">{email.created_at ? new Date(email.created_at).toLocaleString() : '—'}</Typography>
          </Grid>
        </Grid>
      </DialogContent>
    </Dialog>
  );
};

const EmailLogs = () => {
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rowCount, setRowCount] = useState(0);
  const [paginationModel, setPaginationModel] = useState({ page: 0, pageSize: 10 });
  const [selectedEmail, setSelectedEmail] = useState(null);

  const fetchEmails = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const result = await emailService.list({
        limit: paginationModel.pageSize,
        offset: paginationModel.page * paginationModel.pageSize,
      });
      setEmails(result.emails || []);
      setRowCount(result.total);
    } catch (err) {
      setError(err.message || 'Failed to load email logs');
    } finally {
      setLoading(false);
    }
  }, [paginationModel]);

  useEffect(() => { fetchEmails(); }, [fetchEmails]);

  const columns = [
    { field: 'to_email', headerName: 'Recipient', flex: 1, minWidth: 200 },
    { field: 'from_email', headerName: 'From', flex: 1, minWidth: 200 },
    { field: 'subject', headerName: 'Subject', flex: 1, minWidth: 150 },
    { field: 'domain_name', headerName: 'Domain', width: 160 },
    { 
      field: 'status', 
      headerName: 'Status', 
      width: 120,
      renderCell: (params) => (
        <Chip label={params.value} size="small" color={getStatusColor(params.value)} variant="outlined" />
      )
    },
    { 
      field: 'created_at', 
      headerName: 'Time', 
      width: 180,
      valueFormatter: (value) => value ? new Date(value).toLocaleString() : '—',
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 80,
      sortable: false,
      renderCell: (params) => (
        <IconButton size="small" color="primary" onClick={() => setSelectedEmail(params.row)}>
          <VisibilityIcon fontSize="small" />
        </IconButton>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader title="Email Logs" subtitle="Search and trace email delivery across all providers." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TableWrapper
        columns={columns} rows={emails} loading={loading}
        rowCount={rowCount} paginationModel={paginationModel}
        onPaginationModelChange={setPaginationModel} paginationMode="server"
      />
      <EmailDetailsDialog email={selectedEmail} open={Boolean(selectedEmail)} onClose={() => setSelectedEmail(null)} />
    </Box>
  );
};

export default EmailLogs;
