import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Card, CardContent, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, TextField,
  Chip, IconButton, Tooltip, CircularProgress, Alert, InputAdornment,
  Button, Dialog, DialogTitle, DialogContent, DialogActions,
  FormControl, InputLabel, Select, MenuItem, Grid, Checkbox,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import {
  listSuppressions, addSuppression, removeSuppression, bulkRemoveSuppressions,
} from '../services/api';

const REASON_COLORS = {
  bounce: 'error',
  complaint: 'warning',
  manual: 'info',
  unsubscribe: 'default',
};

export default function Suppressions() {
  const [suppressions, setSuppressions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [reasonFilter, setReasonFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState([]);

  // Add dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [addEmail, setAddEmail] = useState('');
  const [addReason, setAddReason] = useState('manual');
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState('');

  // Delete dialog state
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchSuppressions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        limit: rowsPerPage,
        offset: page * rowsPerPage,
      };
      if (search) params.search = search;
      if (reasonFilter) params.reason = reasonFilter;
      const res = await listSuppressions(params);
      setSuppressions(res.data.data.suppressions || []);
      setTotal(res.data.data.total || 0);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load suppressions');
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, search, reasonFilter]);

  useEffect(() => {
    fetchSuppressions();
  }, [fetchSuppressions]);

  const handleAdd = async () => {
    setAddLoading(true);
    setAddError('');
    try {
      await addSuppression({ email: addEmail, reason: addReason });
      setAddOpen(false);
      setAddEmail('');
      setAddReason('manual');
      fetchSuppressions();
    } catch (err) {
      setAddError(err.response?.data?.error?.message || 'Failed to add suppression');
    } finally {
      setAddLoading(false);
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await removeSuppression(deleteDialog.id);
      setDeleteDialog(null);
      fetchSuppressions();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to remove suppression');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleBulkRemove = async () => {
    setDeleteLoading(true);
    try {
      await bulkRemoveSuppressions(selected);
      setSelected([]);
      fetchSuppressions();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Bulk remove failed');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelected(suppressions.map((s) => s.id));
    } else {
      setSelected([]);
    }
  };

  const handleSelect = (id) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Suppressions</Typography>
        <Box display="flex" gap={1}>
          {selected.length > 0 && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteSweepIcon />}
              onClick={handleBulkRemove}
              disabled={deleteLoading}
            >
              Remove {selected.length} Selected
            </Button>
          )}
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setAddOpen(true)}
          >
            Add Suppression
          </Button>
          <Tooltip title="Refresh">
            <IconButton onClick={fetchSuppressions}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ py: 2 }}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={8}>
              <TextField
                fullWidth
                size="small"
                placeholder="Search by email..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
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
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Reason</InputLabel>
                <Select
                  value={reasonFilter}
                  label="Reason"
                  onChange={(e) => {
                    setReasonFilter(e.target.value);
                    setPage(0);
                  }}
                >
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="bounce">Bounce</MenuItem>
                  <MenuItem value="complaint">Complaint</MenuItem>
                  <MenuItem value="manual">Manual</MenuItem>
                  <MenuItem value="unsubscribe">Unsubscribe</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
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
                    <TableCell padding="checkbox">
                      <Checkbox
                        indeterminate={selected.length > 0 && selected.length < suppressions.length}
                        checked={suppressions.length > 0 && selected.length === suppressions.length}
                        onChange={handleSelectAll}
                      />
                    </TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Reason</TableCell>
                    <TableCell>Source</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {suppressions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 6 }}>
                        <Typography color="text.secondary">No suppressions found</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    suppressions.map((s) => (
                      <TableRow key={s.id} hover selected={selected.includes(s.id)}>
                        <TableCell padding="checkbox">
                          <Checkbox
                            checked={selected.includes(s.id)}
                            onChange={() => handleSelect(s.id)}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{s.email}</Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            color={REASON_COLORS[s.reason] || 'default'}
                            label={s.reason}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary">
                            {s.source || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {new Date(s.created_at).toLocaleString()}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Remove">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setDeleteDialog(s)}
                            >
                              <DeleteIcon fontSize="small" />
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

      {/* Add Suppression Dialog */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Suppression</DialogTitle>
        <DialogContent>
          {addError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {addError}
            </Alert>
          )}
          <TextField
            fullWidth
            label="Email Address"
            type="email"
            value={addEmail}
            onChange={(e) => setAddEmail(e.target.value)}
            margin="normal"
            required
          />
          <FormControl fullWidth margin="normal">
            <InputLabel>Reason</InputLabel>
            <Select
              value={addReason}
              label="Reason"
              onChange={(e) => setAddReason(e.target.value)}
            >
              <MenuItem value="manual">Manual</MenuItem>
              <MenuItem value="bounce">Bounce</MenuItem>
              <MenuItem value="complaint">Complaint</MenuItem>
              <MenuItem value="unsubscribe">Unsubscribe</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)} disabled={addLoading}>Cancel</Button>
          <Button
            onClick={handleAdd}
            variant="contained"
            disabled={addLoading || !addEmail}
          >
            {addLoading ? <CircularProgress size={20} /> : 'Add'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteDialog} onClose={() => setDeleteDialog(null)}>
        <DialogTitle>Remove Suppression</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to remove <strong>{deleteDialog?.email}</strong> from the
            suppression list? This email will be able to receive messages again.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialog(null)} disabled={deleteLoading}>Cancel</Button>
          <Button
            onClick={handleDelete}
            variant="contained"
            color="error"
            disabled={deleteLoading}
          >
            {deleteLoading ? <CircularProgress size={20} /> : 'Remove'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
