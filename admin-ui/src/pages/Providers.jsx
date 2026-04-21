import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TableCell, TableRow, Chip, IconButton, Tooltip, Alert } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { listProviders, suspendProvider, activateProvider } from '../services/api';
import useAdminList from '../hooks/useAdminList';
import PageHeader from '../components/shared/PageHeader';
import SearchToolbar from '../components/shared/SearchToolbar';
import DataCard from '../components/shared/DataCard';
import StatusChip from '../components/shared/StatusChip';
import ConfirmDialog from '../components/shared/ConfirmDialog';

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'type', label: 'Type' },
  { key: 'status', label: 'Status' },
  { key: 'failures', label: 'Failures' },
  { key: 'created', label: 'Created' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'inactive', label: 'Inactive' },
];

export default function Providers() {
  const navigate = useNavigate();
  const list = useAdminList(listProviders, { dataKey: 'providers' });
  const [actionDialog, setActionDialog] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const handleAction = async () => {
    if (!actionDialog) return;
    setActionLoading(true);
    try {
      if (actionDialog.action === 'suspend') {
        await suspendProvider(actionDialog.item.id);
      } else {
        await activateProvider(actionDialog.item.id);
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
      <PageHeader title="Providers" onRefresh={list.fetchData} />
      <SearchToolbar
        search={list.search}
        onSearchChange={list.handleSearchChange}
        placeholder="Search providers..."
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
        emptyMessage="No providers found"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.handlePageChange}
        onRowsPerPageChange={list.handleRowsPerPageChange}
        renderRow={(p) => (
          <TableRow key={p.id} hover>
            <TableCell>{p.name || '\u2014'}</TableCell>
            <TableCell>
              <Chip size="small" variant="outlined" label={p.type || p.provider_type || '\u2014'} />
            </TableCell>
            <TableCell><StatusChip status={p.status} /></TableCell>
            <TableCell>{p.failure_count ?? p.failures ?? 0}</TableCell>
            <TableCell>{p.created_at ? new Date(p.created_at).toLocaleDateString() : '\u2014'}</TableCell>
            <TableCell align="right">
              <Tooltip title="View Details">
                <IconButton size="small" onClick={() => navigate(`/providers/${p.id}`)}>
                  <VisibilityIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {p.status === 'active' ? (
                <Tooltip title="Suspend">
                  <IconButton size="small" color="error" onClick={() => setActionDialog({ item: p, action: 'suspend' })}>
                    <BlockIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : (
                <Tooltip title="Activate">
                  <IconButton size="small" color="success" onClick={() => setActionDialog({ item: p, action: 'activate' })}>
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
        title={actionDialog?.action === 'suspend' ? 'Suspend Provider' : 'Activate Provider'}
        message={<>Are you sure you want to {actionDialog?.action} <strong>{actionDialog?.item?.name}</strong>?</>}
        confirmColor={actionDialog?.action === 'suspend' ? 'error' : 'success'}
        loading={actionLoading}
        onClose={() => setActionDialog(null)}
        onConfirm={handleAction}
      />
    </>
  );
}
