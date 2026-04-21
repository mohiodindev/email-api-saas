import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Card, CardContent, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, TextField,
  Chip, IconButton, Tooltip, CircularProgress, Alert, InputAdornment,
  Button, Dialog, DialogTitle, DialogContent, DialogActions, DialogContentText,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import BlockIcon from '@mui/icons-material/Block';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import RefreshIcon from '@mui/icons-material/Refresh';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { listApiKeys, revokeApiKey, regenerateApiKey } from '../services/api';

export default function ApiKeys() {
  const [keys, setKeys] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionDialog, setActionDialog] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [newKey, setNewKey] = useState(null);

  const fetchKeys = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        limit: rowsPerPage,
        offset: page * rowsPerPage,
      };
      if (search) params.search = search;
      const res = await listApiKeys(params);
      setKeys(res.data.data.api_keys || res.data.data.apiKeys || []);
      setTotal(res.data.data.total || 0);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load API keys');
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, search]);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  const handleAction = async () => {
    if (!actionDialog) return;
    setActionLoading(true);
    try {
      if (actionDialog.action === 'revoke') {
        await revokeApiKey(actionDialog.key.id);
        setActionDialog(null);
      } else {
        const res = await regenerateApiKey(actionDialog.key.id);
        setActionDialog(null);
        const generatedKey = res.data.data?.api_key || res.data.data?.key || res.data.data?.apiKey;
        if (generatedKey) {
          setNewKey(generatedKey);
        }
      }
      fetchKeys();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusChip = (status) => {
    const map = {
      active: { color: 'success', label: 'Active' },
      revoked: { color: 'error', label: 'Revoked' },
    };
    const cfg = map[status] || { color: 'default', label: status || '—' };
    return <Chip size="small" color={cfg.color} label={cfg.label} />;
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">API Keys</Typography>
        <Tooltip title="Refresh">
          <IconButton onClick={fetchKeys}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ py: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Search API keys..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              },
            }}
          />
        </CardContent>
      </Card>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {newKey && (
        <Alert
          severity="success"
          sx={{ mb: 2 }}
          action={
            <Tooltip title="Copy">
              <IconButton size="small" onClick={() => copyToClipboard(newKey)}>
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          }
          onClose={() => setNewKey(null)}
        >
          New API key generated: <strong style={{ fontFamily: 'monospace' }}>{newKey}</strong>
        </Alert>
      )}

      <Card>
        {loading ? (
          <Box display="flex" justifyContent="center" py={6}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Key (prefix)</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>User</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Last Used</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {keys.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                        <Typography color="text.secondary">No API keys found</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    keys.map((k) => (
                      <TableRow key={k.id} hover>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {k.key_prefix || k.key?.substring(0, 12) || '—'}...
                        </TableCell>
                        <TableCell>{k.name || '—'}</TableCell>
                        <TableCell>{k.user_email || k.user_name || '—'}</TableCell>
                        <TableCell>{getStatusChip(k.status)}</TableCell>
                        <TableCell>
                          {k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : 'Never'}
                        </TableCell>
                        <TableCell>
                          {k.created_at ? new Date(k.created_at).toLocaleDateString() : '—'}
                        </TableCell>
                        <TableCell align="right">
                          {k.status === 'active' && (
                            <>
                              <Tooltip title="Regenerate">
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={() => setActionDialog({ key: k, action: 'regenerate' })}
                                >
                                  <AutorenewIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Revoke">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => setActionDialog({ key: k, action: 'revoke' })}
                                >
                                  <BlockIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={total}
              page={page}
              onPageChange={(_, p) => setPage(p)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(e) => {
                setRowsPerPage(parseInt(e.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={[10, 25, 50, 100]}
            />
          </>
        )}
      </Card>

      <Dialog open={!!actionDialog} onClose={() => setActionDialog(null)}>
        <DialogTitle>
          {actionDialog?.action === 'revoke' ? 'Revoke API Key' : 'Regenerate API Key'}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {actionDialog?.action === 'revoke'
              ? 'This will permanently revoke the API key. The user will no longer be able to authenticate with it.'
              : 'This will generate a new API key and invalidate the old one. Make sure to share the new key with the user.'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActionDialog(null)} disabled={actionLoading}>Cancel</Button>
          <Button
            onClick={handleAction}
            variant="contained"
            color={actionDialog?.action === 'revoke' ? 'error' : 'primary'}
            disabled={actionLoading}
          >
            {actionLoading ? <CircularProgress size={20} /> : 'Confirm'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
