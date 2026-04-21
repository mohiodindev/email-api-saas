import { useState } from 'react';
import { TableCell, TableRow, IconButton, Tooltip, Alert } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import VerifiedIcon from '@mui/icons-material/Verified';
import { listDomains, forceVerifyDomain, suspendDomain } from '../services/api';
import useAdminList from '../hooks/useAdminList';
import PageHeader from '../components/shared/PageHeader';
import SearchToolbar from '../components/shared/SearchToolbar';
import DataCard from '../components/shared/DataCard';
import StatusChip from '../components/shared/StatusChip';
import ConfirmDialog from '../components/shared/ConfirmDialog';

const COLUMNS = [
  { key: 'domain', label: 'Domain' },
  { key: 'user', label: 'User' },
  { key: 'status', label: 'Status' },
  { key: 'created', label: 'Created' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

export default function Domains() {
  const list = useAdminList(listDomains, { dataKey: 'domains' });
  const [actionDialog, setActionDialog] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const handleAction = async () => {
    if (!actionDialog) return;
    setActionLoading(true);
    try {
      if (actionDialog.action === 'verify') {
        await forceVerifyDomain(actionDialog.item.id);
      } else {
        await suspendDomain(actionDialog.item.id);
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
      <PageHeader title="Domains" onRefresh={list.fetchData} />
      <SearchToolbar
        search={list.search}
        onSearchChange={list.handleSearchChange}
        placeholder="Search domains..."
      />
      {list.error && <Alert severity="error" sx={{ mb: 2 }}>{list.error}</Alert>}
      <DataCard
        loading={list.loading}
        columns={COLUMNS}
        rows={list.items}
        emptyMessage="No domains found"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.handlePageChange}
        onRowsPerPageChange={list.handleRowsPerPageChange}
        renderRow={(d) => (
          <TableRow key={d.id} hover>
            <TableCell sx={{ fontWeight: 500 }}>{d.domain || d.name || '\u2014'}</TableCell>
            <TableCell>{d.user_email || d.user_name || '\u2014'}</TableCell>
            <TableCell><StatusChip status={d.status} /></TableCell>
            <TableCell>{d.created_at ? new Date(d.created_at).toLocaleDateString() : '\u2014'}</TableCell>
            <TableCell align="right">
              <Tooltip title="Force Verify">
                <IconButton size="small" color="primary" onClick={() => setActionDialog({ item: d, action: 'verify' })}>
                  <VerifiedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Suspend">
                <IconButton size="small" color="error" onClick={() => setActionDialog({ item: d, action: 'suspend' })}>
                  <BlockIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </TableCell>
          </TableRow>
        )}
      />
      <ConfirmDialog
        open={!!actionDialog}
        title={actionDialog?.action === 'verify' ? 'Force Verify Domain' : 'Suspend Domain'}
        message={<>Are you sure you want to {actionDialog?.action === 'verify' ? 'force verify' : 'suspend'} <strong>{actionDialog?.item?.domain || actionDialog?.item?.name}</strong>?</>}
        confirmColor={actionDialog?.action === 'verify' ? 'primary' : 'error'}
        loading={actionLoading}
        onClose={() => setActionDialog(null)}
        onConfirm={handleAction}
      />
    </>
  );
}
