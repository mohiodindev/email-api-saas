import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Grid, CircularProgress, Alert, IconButton, Tooltip,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Chip, Typography,
} from '@mui/material';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import { getOrganization, suspendOrganization, activateOrganization, removeOrgMember } from '../services/api';
import useAdminDetail from '../hooks/useAdminDetail';
import DetailHeader from '../components/shared/DetailHeader';
import DetailCard from '../components/shared/DetailCard';
import InfoRow from '../components/shared/InfoRow';
import SuspendActivateActions from '../components/shared/SuspendActivateActions';
import ConfirmDialog from '../components/shared/ConfirmDialog';

export default function OrganizationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: org, loading, error, actionLoading, executeAction } = useAdminDetail(getOrganization, id);
  const [removeDialog, setRemoveDialog] = useState(null);

  const handleRemoveMember = async () => {
    if (!removeDialog) return;
    await executeAction(removeOrgMember, id, removeDialog.id);
    setRemoveDialog(null);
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
          <DetailCard title="Details" status={org.status}>
            <InfoRow label="ID" value={org.id} />
            <InfoRow label="Name" value={org.name} />
            <InfoRow label="Owner" value={org.owner_email || org.owner_name} />
            <InfoRow label="Created" value={org.created_at ? new Date(org.created_at).toLocaleString() : null} />
            <InfoRow label="Updated" value={org.updated_at ? new Date(org.updated_at).toLocaleString() : null} />
            <SuspendActivateActions
              status={org.status}
              onSuspend={() => executeAction(suspendOrganization, id)}
              onActivate={() => executeAction(activateOrganization, id)}
              disabled={actionLoading}
            />
          </DetailCard>
        </Grid>

        <Grid item xs={12} md={6}>
          <DetailCard title={`Members (${members.length})`}>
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
          </DetailCard>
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
