import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, Grid, Button,
  CircularProgress, Alert, Divider, IconButton, Tooltip,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Chip, Typography,
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import { getOrganization, suspendOrganization, activateOrganization, removeOrgMember } from '../services/api';
import DetailHeader from '../components/shared/DetailHeader';
import InfoRow from '../components/shared/InfoRow';
import StatusChip from '../components/shared/StatusChip';
import ConfirmDialog from '../components/shared/ConfirmDialog';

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

  useEffect(() => { fetchOrg(); }, [id]);

  const handleAction = async (action) => {
    setActionLoading(true);
    try {
      if (action === 'suspend') await suspendOrganization(id);
      else await activateOrganization(id);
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

  if (loading) return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>;
  if (error && !org) return <Alert severity="error">{error}</Alert>;

  const members = org.members || [];

  return (
    <Box>
      <DetailHeader title="Organization Details" backTo="Organizations" onBack={() => navigate('/organizations')} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6">Details</Typography>
                <StatusChip status={org.status} size="medium" />
              </Box>
              <Divider sx={{ mb: 2 }} />
              <InfoRow label="ID" value={org.id} />
              <InfoRow label="Name" value={org.name} />
              <InfoRow label="Owner" value={org.owner_email || org.owner_name} />
              <InfoRow label="Created" value={org.created_at ? new Date(org.created_at).toLocaleString() : null} />
              <InfoRow label="Updated" value={org.updated_at ? new Date(org.updated_at).toLocaleString() : null} />
              <Box display="flex" gap={2} mt={3}>
                {org.status === 'active' ? (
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
                          <TableCell>{m.name || '\u2014'}</TableCell>
                          <TableCell>{m.email || '\u2014'}</TableCell>
                          <TableCell><Chip size="small" variant="outlined" label={m.role || 'member'} /></TableCell>
                          <TableCell align="right">
                            <Tooltip title="Remove Member">
                              <IconButton size="small" color="error" onClick={() => setRemoveDialog(m)}>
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

      <ConfirmDialog
        open={!!removeDialog}
        title="Remove Member"
        message={<>Are you sure you want to remove <strong>{removeDialog?.email || removeDialog?.name}</strong> from this organization?</>}
        confirmLabel="Remove"
        confirmColor="error"
        loading={actionLoading}
        onClose={() => setRemoveDialog(null)}
        onConfirm={handleRemoveMember}
      />
    </Box>
  );
}
