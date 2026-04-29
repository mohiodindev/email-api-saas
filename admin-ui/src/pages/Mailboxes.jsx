import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TableCell, TableRow, IconButton, Tooltip, Alert } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { listMailboxes, suspendMailbox, activateMailbox } from '../services/api';
import useAdminList from '../hooks/useAdminList';
import PageHeader from '../components/shared/PageHeader';
import SearchToolbar from '../components/shared/SearchToolbar';
import DataCard from '../components/shared/DataCard';
import StatusChip from '../components/shared/StatusChip';
import ConfirmDialog from '../components/shared/ConfirmDialog';

const COLUMNS = [
  { key: 'email', label: 'Email' },
  { key: 'user', label: 'User' },
  { key: 'domain', label: 'Domain' },
  { key: 'status', label: 'Status' },
  { key: 'quota', label: 'Quota' },
  { key: 'created', label: 'Created' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
];

export default function Mailboxes() {
  const navigate = useNavigate();
  const list = useAdminList(listMailboxes, { dataKey: 'mailboxes' });
  const [actionDialog, setActionDialog] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const handleAction = async () => {
    if (!actionDialog) return;
    setActionLoading(true);
    try {
      if (actionDialog.action === 'suspend') {
        await suspendMailbox(actionDialog.item.id);
      } else {
        await activateMailbox(actionDialog.item.id);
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
      <PageHeader title="Mailboxes" onRefresh={list.fetchData} />
      <SearchToolbar
        search={list.search}
        onSearchChange={list.handleSearchChange}
        placeholder="Search mailboxes..."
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
        emptyMessage="No mailboxes found"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.handlePageChange}
        onRowsPerPageChange={list.handleRowsPerPageChange}
        renderRow={(mb) => (
          <TableRow key={mb.id} hover>
            <TableCell>{mb.email || mb.address || '\u2014'}</TableCell>
            <TableCell>{mb.user_email || mb.user_name || '\u2014'}</TableCell>
            <TableCell>{mb.domain || mb.domain_name || '\u2014'}</TableCell>
            <TableCell><StatusChip status={mb.status} /></TableCell>
            <TableCell>{mb.quota_mb != null ? `${mb.quota_mb} MB` : '\u2014'}</TableCell>
            <TableCell>{mb.created_at ? new Date(mb.created_at).toLocaleDateString() : '\u2014'}</TableCell>
            <TableCell align="right">
              <Tooltip title="View Details">
                <IconButton size="small" onClick={() => navigate(`/mailboxes/${mb.id}`)}>
                  <VisibilityIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {mb.status === 'active' ? (
                <Tooltip title="Suspend">
                  <IconButton size="small" color="error" onClick={() => setActionDialog({ item: mb, action: 'suspend' })}>
                    <BlockIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : (
                <Tooltip title="Activate">
                  <IconButton size="small" color="success" onClick={() => setActionDialog({ item: mb, action: 'activate' })}>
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
        title={actionDialog?.action === 'suspend' ? 'Suspend Mailbox' : 'Activate Mailbox'}
        message={<>Are you sure you want to {actionDialog?.action} <strong>{actionDialog?.item?.email || actionDialog?.item?.address}</strong>?</>}
        confirmColor={actionDialog?.action === 'suspend' ? 'error' : 'success'}
        loading={actionLoading}
        onClose={() => setActionDialog(null)}
        onConfirm={handleAction}
      />
    </>
  );
}
