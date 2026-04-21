import { useState, useEffect } from 'react';
import {
  Box, Typography, Card, CardContent, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Chip, CircularProgress, Alert,
  IconButton, Tooltip,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { listPlans } from '../services/api';

export default function Plans() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchPlans = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listPlans();
      setPlans(res.data.data.plans || res.data.data || []);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load plans');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, []);

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Plans</Typography>
        <Tooltip title="Refresh">
          <IconButton onClick={fetchPlans}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card>
        {loading ? (
          <Box display="flex" justifyContent="center" py={6}>
            <CircularProgress />
          </Box>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Price</TableCell>
                  <TableCell>Email Limit</TableCell>
                  <TableCell>Features</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(Array.isArray(plans) ? plans : []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                      <Typography color="text.secondary">No plans found</Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  (Array.isArray(plans) ? plans : []).map((plan) => (
                    <TableRow key={plan.id} hover>
                      <TableCell sx={{ fontWeight: 500 }}>{plan.name || '—'}</TableCell>
                      <TableCell>
                        {plan.price != null ? `$${Number(plan.price).toFixed(2)}/mo` : 'Free'}
                      </TableCell>
                      <TableCell>
                        {plan.email_limit?.toLocaleString() || plan.emailLimit?.toLocaleString() || 'Unlimited'}
                      </TableCell>
                      <TableCell>
                        <Box display="flex" gap={0.5} flexWrap="wrap">
                          {plan.features && typeof plan.features === 'object'
                            ? Object.entries(plan.features)
                                .filter(([, v]) => v)
                                .slice(0, 3)
                                .map(([k]) => (
                                  <Chip key={k} size="small" variant="outlined" label={k.replace(/_/g, ' ')} />
                                ))
                            : '—'}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={plan.is_active !== false ? 'success' : 'default'}
                          label={plan.is_active !== false ? 'Active' : 'Inactive'}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Box>
  );
}
