import React, { useState, useEffect, useCallback } from 'react';
import { Box, Chip, IconButton, Alert } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import ConfirmDialog from '../../components/dialogs/ConfirmDialog';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { apiKeyService } from '../../services/adminService';

const ApiKeysList = () => {
  const [apiKeys, setApiKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rowCount, setRowCount] = useState(0);
  const [paginationModel, setPaginationModel] = useState({ page: 0, pageSize: 10 });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, keyData: null, actionType: '' });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const showSnackbar = (message, severity = 'success') => setSnackbar({ open: true, message, severity });

  const fetchKeys = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const result = await apiKeyService.list({
        limit: paginationModel.pageSize,
        offset: paginationModel.page * paginationModel.pageSize,
      });
      setApiKeys(result.apiKeys || []);
      setRowCount(result.total);
    } catch (err) {
      setError(err.message || 'Failed to load API keys');
    } finally {
      setLoading(false);
    }
  }, [paginationModel]);

  useEffect(() => { fetchKeys(); }, [fetchKeys]);

  const handleActionConfirm = async () => {
    const { keyData, actionType } = confirmDialog;
    try {
      if (actionType === 'revoke') {
        await apiKeyService.revoke(keyData.id);
        showSnackbar('API Key revoked successfully');
      } else if (actionType === 'regenerate') {
        const result = await apiKeyService.regenerate(keyData.id);
        showSnackbar(`API Key regenerated. New key: ${result.newKey?.raw_key?.substring(0, 16)}...`);
      }
      fetchKeys();
    } catch (err) {
      showSnackbar(err.message || `Failed to ${actionType} API key`, 'error');
    }
    setConfirmDialog({ open: false, keyData: null, actionType: '' });
  };

  const columns = [
    { field: 'key_name', headerName: 'Key Name', flex: 1, minWidth: 150 },
    { field: 'key_prefix', headerName: 'Prefix', width: 130 },
    { field: 'user_email', headerName: 'Owner Email', flex: 1, minWidth: 150 },
    { field: 'domain_name', headerName: 'Domain', width: 150 },
    { 
      field: 'status', 
      headerName: 'Status', 
      width: 120,
      renderCell: (params) => (
        <Chip label={params.value} size="small" color={params.value === 'active' ? 'success' : 'error'} variant="outlined" />
      )
    },
    { field: 'last_used_at', headerName: 'Last Used', width: 160,
      valueFormatter: (value) => value ? new Date(value).toLocaleString() : 'Never' },
    { field: 'expires_at', headerName: 'Expires', width: 160,
      valueFormatter: (value) => value ? new Date(value).toLocaleString() : 'Never' },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 120,
      sortable: false,
      renderCell: (params) => {
        const keyData = params.row;
        return (
          <Box>
            <IconButton size="small" color="primary" title="Regenerate Key" onClick={() => setConfirmDialog({ open: true, keyData, actionType: 'regenerate' })}>
              <AutorenewIcon fontSize="small" />
            </IconButton>
            {keyData.status === 'active' && (
              <IconButton size="small" color="error" title="Revoke Key" onClick={() => setConfirmDialog({ open: true, keyData, actionType: 'revoke' })}>
                <BlockIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        );
      },
    },
  ];

  return (
    <Box>
      <PageHeader title="API Keys" subtitle="Manage and trace active user API keys." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TableWrapper
        columns={columns} rows={apiKeys} loading={loading}
        rowCount={rowCount} paginationModel={paginationModel}
        onPaginationModelChange={setPaginationModel} paginationMode="server"
      />
      <ConfirmDialog 
        open={confirmDialog.open} 
        title={confirmDialog.actionType === 'revoke' ? 'Revoke API Key' : 'Regenerate API Key'}
        message={
          confirmDialog.actionType === 'revoke' 
          ? `Are you sure you want to revoke ${confirmDialog.keyData?.key_name}? Integrations using this key will fail immediately.`
          : `Are you sure you want to regenerate ${confirmDialog.keyData?.key_name}? The old key will stop working immediately.`
        }
        confirmColor={confirmDialog.actionType === 'revoke' ? 'error' : 'primary'}
        onConfirm={handleActionConfirm}
        onCancel={() => setConfirmDialog({ open: false, keyData: null, actionType: '' })}
      />
      <SnackbarAlert {...snackbar} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} />
    </Box>
  );
};

export default ApiKeysList;
