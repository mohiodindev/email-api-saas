import { useState } from 'react';
import {
  TableCell, TableRow, IconButton, Tooltip, Alert,
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { listApiKeys, revokeApiKey, regenerateApiKey } from '../services/api';
import useAdminList from '../hooks/useAdminList';
import PageHeader from '../components/shared/PageHeader';
import SearchToolbar from '../components/shared/SearchToolbar';
import DataCard from '../components/shared/DataCard';
import StatusChip from '../components/shared/StatusChip';
import ConfirmDialog from '../components/shared/ConfirmDialog';

const COLUMNS = [
  { key: 'prefix', label: 'Key (prefix)' },
  { key: 'name', label: 'Name' },
  { key: 'user', label: 'User' },
  { key: 'status', label: 'Status' },
  { key: 'lastUsed', label: 'Last Used' },
  { key: 'created', label: 'Created' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

function keysFetcher(params) {
  return listApiKeys(params).then((res) => {
    const data = res.data.data;
    if (data.api_keys) return res;
    if (data.apiKeys) {
      res.data.data = { ...data, api_keys: data.apiKeys, total: data.total };
    }
    return res;
  });
}

export default function ApiKeys() {
  const list = useAdminList(keysFetcher, { dataKey: 'api_keys' });
  const [actionDialog, setActionDialog] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [newKey, setNewKey] = useState(null);

  const handleAction = async () => {
    if (!actionDialog) return;
    setActionLoading(true);
    try {
      if (actionDialog.action === 'revoke') {
        await revokeApiKey(actionDialog.item.id);
        setActionDialog(null);
      } else {
        const res = await regenerateApiKey(actionDialog.item.id);
        setActionDialog(null);
        const generatedKey = res.data.data?.api_key || res.data.data?.key || res.data.data?.apiKey;
        if (generatedKey) setNewKey(generatedKey);
      }
      list.fetchData();
    } catch (err) {
      list.setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <>
      <PageHeader title="API Keys" onRefresh={list.fetchData} />
      <SearchToolbar
        search={list.search}
        onSearchChange={list.handleSearchChange}
        placeholder="Search API keys..."
      />
      {list.error && <Alert severity="error" sx={{ mb: 2 }}>{list.error}</Alert>}
      {newKey && (
        <Alert
          severity="success"
          sx={{ mb: 2 }}
          action={
            <Tooltip title="Copy">
              <IconButton size="small" onClick={() => navigator.clipboard.writeText(newKey)}>
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          }
          onClose={() => setNewKey(null)}
        >
          New API key generated: <strong style={{ fontFamily: 'monospace' }}>{newKey}</strong>
        </Alert>
      )}
      <DataCard
        loading={list.loading}
        columns={COLUMNS}
        rows={list.items}
        emptyMessage="No API keys found"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.handlePageChange}
        onRowsPerPageChange={list.handleRowsPerPageChange}
        renderRow={(k) => (
          <TableRow key={k.id} hover>
            <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
              {k.key_prefix || k.key?.substring(0, 12) || '\u2014'}...
            </TableCell>
            <TableCell>{k.name || '\u2014'}</TableCell>
            <TableCell>{k.user_email || k.user_name || '\u2014'}</TableCell>
            <TableCell><StatusChip status={k.status} /></TableCell>
            <TableCell>{k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : 'Never'}</TableCell>
            <TableCell>{k.created_at ? new Date(k.created_at).toLocaleDateString() : '\u2014'}</TableCell>
            <TableCell align="right">
              {k.status === 'active' && (
                <>
                  <Tooltip title="Regenerate">
                    <IconButton size="small" color="primary" onClick={() => setActionDialog({ item: k, action: 'regenerate' })}>
                      <AutorenewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Revoke">
                    <IconButton size="small" color="error" onClick={() => setActionDialog({ item: k, action: 'revoke' })}>
                      <BlockIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </>
              )}
            </TableCell>
          </TableRow>
        )}
      />
      <ConfirmDialog
        open={!!actionDialog}
        title={actionDialog?.action === 'revoke' ? 'Revoke API Key' : 'Regenerate API Key'}
        message={actionDialog?.action === 'revoke'
          ? 'This will permanently revoke the API key. The user will no longer be able to authenticate with it.'
          : 'This will generate a new API key and invalidate the old one. Make sure to share the new key with the user.'}
        confirmColor={actionDialog?.action === 'revoke' ? 'error' : 'primary'}
        loading={actionLoading}
        onClose={() => setActionDialog(null)}
        onConfirm={handleAction}
      />
    </>
  );
}
