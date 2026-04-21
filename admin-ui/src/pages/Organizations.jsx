import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TableCell, TableRow, IconButton, Tooltip, Alert } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { listOrganizations, suspendOrganization, activateOrganization } from '../services/api';
import useAdminList from '../hooks/useAdminList';
import PageHeader from '../components/shared/PageHeader';
import SearchToolbar from '../components/shared/SearchToolbar';
import DataCard from '../components/shared/DataCard';
import StatusChip from '../components/shared/StatusChip';
import ConfirmDialog from '../components/shared/ConfirmDialog';

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'owner', label: 'Owner' },
  { key: 'status', label: 'Status' },
  { key: 'members', label: 'Members' },
  { key: 'created', label: 'Created' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
];

export default function Organizations() {
  const navigate = useNavigate();
  const list = useAdminList(listOrganizations, { dataKey: 'organizations' });
  const [actionDialog, setActionDialog] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const handleAction = async () => {
    if (!actionDialog) return;
    setActionLoading(true);
    try {
      if (actionDialog.action === 'suspend') {
        await suspendOrganization(actionDialog.item.id);
      } else {
        await activateOrganization(actionDialog.item.id);
      }
      setActionDialog(null);
      list.fetchData();
    } catch (err) {
      list.setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <>
      <PageHeader title="Organizations" onRefresh={list.fetchData} />
      <SearchToolbar
        search={list.search}
        onSearchChange={list.handleSearchChange}
        placeholder="Search organizations..."
        filter={{
          label: 'Status',
          value: list.filter,
          onChange: list.handleFilterChange,
          options: STATUS_OPTIONS,
        }}
      />
      {list.error && <Alert severity="error" sx={{ mb: 2 }}>{list.error}</Alert>}
      <DataCard
        loading={list.loading}
        columns={COLUMNS}
        rows={list.items}
        emptyMessage="No organizations found"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.handlePageChange}
        onRowsPerPageChange={list.handleRowsPerPageChange}
        renderRow={(org) => (
          <TableRow key={org.id} hover>
            <TableCell>{org.name || '\u2014'}</TableCell>
            <TableCell>{org.owner_email || org.owner_name || '\u2014'}</TableCell>
            <TableCell><StatusChip status={org.status} /></TableCell>
            <TableCell>{org.member_count ?? '\u2014'}</TableCell>
            <TableCell>{org.created_at ? new Date(org.created_at).toLocaleDateString() : '\u2014'}</TableCell>
            <TableCell align="right">
              <Tooltip title="View Details">
                <IconButton size="small" onClick={() => navigate(`/organizations/${org.id}`)}>
                  <VisibilityIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {org.status === 'active' ? (
                <Tooltip title="Suspend">
                  <IconButton size="small" color="error" onClick={() => setActionDialog({ item: org, action: 'suspend' })}>
                    <BlockIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : (
                <Tooltip title="Activate">
                  <IconButton size="small" color="success" onClick={() => setActionDialog({ item: org, action: 'activate' })}>
                    <CheckCircleIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </TableCell>
          </TableRow>
        )}
      />
      <ConfirmDialog
        open={!!actionDialog}
        title={actionDialog?.action === 'suspend' ? 'Suspend Organization' : 'Activate Organization'}
        message={<>Are you sure you want to {actionDialog?.action} <strong>{actionDialog?.item?.name}</strong>?</>}
        confirmColor={actionDialog?.action === 'suspend' ? 'error' : 'success'}
        loading={actionLoading}
        onClose={() => setActionDialog(null)}
        onConfirm={handleAction}
      />
    </>
  );
}
