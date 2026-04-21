import { useState, useEffect } from 'react';
import {
  Box, Card, Chip, CircularProgress, Alert,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { listPlans } from '../services/api';
import PageHeader from '../components/shared/PageHeader';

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

  useEffect(() => { fetchPlans(); }, []);

  const plansList = Array.isArray(plans) ? plans : [];

  return (
    <>
      <PageHeader title="Plans" onRefresh={fetchPlans} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Card>
        {loading ? (
          <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>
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
                {plansList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                      <Typography color="text.secondary">No plans found</Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  plansList.map((plan) => (
                    <TableRow key={plan.id} hover>
                      <TableCell sx={{ fontWeight: 500 }}>{plan.name || '\u2014'}</TableCell>
                      <TableCell>{plan.price != null ? `$${Number(plan.price).toFixed(2)}/mo` : 'Free'}</TableCell>
                      <TableCell>{plan.email_limit?.toLocaleString() || plan.emailLimit?.toLocaleString() || 'Unlimited'}</TableCell>
                      <TableCell>
                        <Box display="flex" gap={0.5} flexWrap="wrap">
                          {plan.features && typeof plan.features === 'object'
                            ? Object.entries(plan.features).filter(([, v]) => v).slice(0, 3).map(([k]) => (
                                <Chip key={k} size="small" variant="outlined" label={k.replace(/_/g, ' ')} />
                              ))
                            : '\u2014'}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" color={plan.is_active !== false ? 'success' : 'default'} label={plan.is_active !== false ? 'Active' : 'Inactive'} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </>
  );
}
