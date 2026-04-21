import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Card, CardContent, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, TextField,
  Chip, IconButton, Tooltip, CircularProgress, Alert, InputAdornment,
  Grid, FormControl, InputLabel, Select, MenuItem,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityIcon from '@mui/icons-material/Visibility';
import RefreshIcon from '@mui/icons-material/Refresh';
import { listBounces } from '../services/api';

const BOUNCE_COLORS = {
  hard: 'error',
  soft: 'warning',
  complaint: 'info',
};

export default function Bounces() {
  const [bounces, setBounces] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [bounceType, setBounceType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const fetchBounces = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        limit: rowsPerPage,
        offset: page * rowsPerPage,
      };
      if (search) params.search = search;
      if (bounceType) params.bounceType = bounceType;
      const res = await listBounces(params);
      setBounces(res.data.data.bounces || res.data.data.bounce_events || []);
      setTotal(res.data.data.total || 0);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load bounces');
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, search, bounceType]);

  useEffect(() => {
    fetchBounces();
  }, [fetchBounces]);

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Bounce Events</Typography>
        <Tooltip title="Refresh">
          <IconButton onClick={fetchBounces}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ py: 2 }}>
          <Grid container spacing={2} alignItems="center">
            <Grid size={{ xs: 12, md: 8 }}>
              <TextField
                fullWidth
                size="small"
                placeholder="Search by email..."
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
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Bounce Type</InputLabel>
                <Select
                  value={bounceType}
                  label="Bounce Type"
                  onChange={(e) => { setBounceType(e.target.value); setPage(0); }}
                >
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="hard">Hard</MenuItem>
                  <MenuItem value="soft">Soft</MenuItem>
                  <MenuItem value="complaint">Complaint</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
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
                    <TableCell>Email</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Provider</TableCell>
                    <TableCell>User</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {bounces.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 6 }}>
                        <Typography color="text.secondary">No bounce events found</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    bounces.map((b) => (
                      <TableRow key={b.id} hover>
                        <TableCell>{b.email || b.recipient_email || '—'}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            color={BOUNCE_COLORS[b.bounce_type] || 'default'}
                            label={b.bounce_type || '—'}
                          />
                        </TableCell>
                        <TableCell>{b.provider || '—'}</TableCell>
                        <TableCell>{b.user_email || b.user_name || '—'}</TableCell>
                        <TableCell>
                          {b.created_at ? new Date(b.created_at).toLocaleDateString() : '—'}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="View Details">
                            <IconButton size="small" onClick={() => navigate(`/bounces/${b.id}`)}>
                              <VisibilityIcon fontSize="small" />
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
    </Box>
  );
}
