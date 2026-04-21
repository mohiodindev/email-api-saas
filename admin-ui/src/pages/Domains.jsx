import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Card, CardContent, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, TextField,
  Chip, IconButton, Tooltip, CircularProgress, Alert, InputAdornment,
  Button, Dialog, DialogTitle, DialogContent, DialogActions, DialogContentText,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import BlockIcon from '@mui/icons-material/Block';
import VerifiedIcon from '@mui/icons-material/Verified';
import RefreshIcon from '@mui/icons-material/Refresh';
import { listDomains, forceVerifyDomain, suspendDomain } from '../services/api';

export default function Domains() {
  const [domains, setDomains] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionDialog, setActionDialog] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchDomains = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        limit: rowsPerPage,
        offset: page * rowsPerPage,
      };
      if (search) params.search = search;
      const res = await listDomains(params);
      setDomains(res.data.data.domains || []);
      setTotal(res.data.data.total || 0);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load domains');
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, search]);

  useEffect(() => {
    fetchDomains();
  }, [fetchDomains]);

  const handleAction = async () => {
    if (!actionDialog) return;
    setActionLoading(true);
    try {
      if (actionDialog.action === 'verify') {
        await forceVerifyDomain(actionDialog.domain.id);
      } else {
        await suspendDomain(actionDialog.domain.id);
      }
      setActionDialog(null);
      fetchDomains();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusChip = (status) => {
    const map = {
      verified: { color: 'success', label: 'Verified' },
      pending: { color: 'warning', label: 'Pending' },
      suspended: { color: 'error', label: 'Suspended' },
      failed: { color: 'error', label: 'Failed' },
    };
    const cfg = map[status] || { color: 'default', label: status || '—' };
    return <Chip size="small" color={cfg.color} label={cfg.label} />;
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Domains</Typography>
        <Tooltip title="Refresh">
          <IconButton onClick={fetchDomains}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ py: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Search domains..."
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
                    <TableCell>Domain</TableCell>
                    <TableCell>User</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {domains.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                        <Typography color="text.secondary">No domains found</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    domains.map((d) => (
                      <TableRow key={d.id} hover>
                        <TableCell sx={{ fontWeight: 500 }}>{d.domain || d.name || '—'}</TableCell>
                        <TableCell>{d.user_email || d.user_name || '—'}</TableCell>
                        <TableCell>{getStatusChip(d.status)}</TableCell>
                        <TableCell>
                          {d.created_at ? new Date(d.created_at).toLocaleDateString() : '—'}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Force Verify">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => setActionDialog({ domain: d, action: 'verify' })}
                            >
                              <VerifiedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Suspend">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setActionDialog({ domain: d, action: 'suspend' })}
                            >
                              <BlockIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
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
          {actionDialog?.action === 'verify' ? 'Force Verify Domain' : 'Suspend Domain'}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to {actionDialog?.action === 'verify' ? 'force verify' : 'suspend'}{' '}
            <strong>{actionDialog?.domain?.domain || actionDialog?.domain?.name}</strong>?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActionDialog(null)} disabled={actionLoading}>Cancel</Button>
          <Button
            onClick={handleAction}
            variant="contained"
            color={actionDialog?.action === 'verify' ? 'primary' : 'error'}
            disabled={actionLoading}
          >
            {actionLoading ? <CircularProgress size={20} /> : 'Confirm'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
