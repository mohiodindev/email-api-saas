import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Typography, Card, CardContent, Grid, Chip, Button,
  CircularProgress, Alert, Divider, IconButton, Tooltip,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Dialog, DialogTitle, DialogContent, DialogActions, DialogContentText,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import { getOrganization, suspendOrganization, activateOrganization, removeOrgMember } from '../services/api';

function InfoRow({ label, value }) {
  return (
    <Box display="flex" justifyContent="space-between" py={1}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" fontWeight={500}>{value || '—'}</Typography>
    </Box>
  );
}

export default function OrganizationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [removeDialog, setRemoveDialog] = useState(null);

  const fetchOrg = async () => {
    setLoading(true);
    try {
      const res = await getOrganization(id);
      setOrg(res.data.data);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load organization');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrg();
  }, [id]);

  const handleAction = async (action) => {
    setActionLoading(true);
    try {
      if (action === 'suspend') {
        await suspendOrganization(id);
      } else {
        await activateOrganization(id);
      }
      fetchOrg();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!removeDialog) return;
    setActionLoading(true);
    try {
      await removeOrgMember(id, removeDialog.id);
      setRemoveDialog(null);
      fetchOrg();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to remove member');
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

  if (error && !org) {
    return <Alert severity="error">{error}</Alert>;
  }

  const getStatusChip = (status) => {
    const map = {
      active: { color: 'success', label: 'Active' },
      suspended: { color: 'error', label: 'Suspended' },
    };
    const cfg = map[status] || { color: 'default', label: status || '—' };
    return <Chip color={cfg.color} label={cfg.label} />;
  };

  const members = org.members || [];

  return (
    <Box>
      <Box display="flex" alignItems="center" gap={2} mb={3}>
        <Tooltip title="Back to Organizations">
          <IconButton onClick={() => navigate('/organizations')}>
            <ArrowBackIcon />
          </IconButton>
        </Tooltip>
        <Typography variant="h4">Organization Details</Typography>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6">Details</Typography>
                {getStatusChip(org.status)}
              </Box>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="ID" value={org.id} />
              <InfoRow label="Name" value={org.name} />
              <InfoRow label="Owner" value={org.owner_email || org.owner_name} />
              <InfoRow label="Created" value={org.created_at ? new Date(org.created_at).toLocaleString() : null} />
              <InfoRow label="Updated" value={org.updated_at ? new Date(org.updated_at).toLocaleString() : null} />

              <Box display="flex" gap={2} mt={3}>
                {org.status === 'active' ? (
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
              <Typography variant="h6" gutterBottom>Members ({members.length})</Typography>
              <Divider sx={{ mb: 2 }} />
              {members.length === 0 ? (
                <Typography color="text.secondary">No members</Typography>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Name</TableCell>
                        <TableCell>Email</TableCell>
                        <TableCell>Role</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {members.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell>{m.name || '—'}</TableCell>
                          <TableCell>{m.email || '—'}</TableCell>
                          <TableCell>
                            <Chip size="small" variant="outlined" label={m.role || 'member'} />
                          </TableCell>
                          <TableCell align="right">
                            <Tooltip title="Remove Member">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => setRemoveDialog(m)}
                              >
                                <PersonRemoveIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={!!removeDialog} onClose={() => setRemoveDialog(null)}>
        <DialogTitle>Remove Member</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to remove <strong>{removeDialog?.email || removeDialog?.name}</strong> from this organization?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveDialog(null)} disabled={actionLoading}>Cancel</Button>
          <Button
            onClick={handleRemoveMember}
            variant="contained"
            color="error"
            disabled={actionLoading}
          >
            {actionLoading ? <CircularProgress size={20} /> : 'Remove'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
