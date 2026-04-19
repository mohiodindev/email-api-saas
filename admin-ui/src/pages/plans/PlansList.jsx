import React, { useState, useEffect } from 'react';
import { Box, Chip, IconButton, Alert } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { planService } from '../../services/adminService';

const PlansList = () => {
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  useEffect(() => {
    const fetchPlans = async () => {
      try {
        setLoading(true);
        const result = await planService.list();
        // Backend returns { plans: [...] }
        const plansData = result.plans || result || [];
        setPlans(plansData);
      } catch (err) {
        setError(err.message || 'Failed to load plans');
      } finally {
        setLoading(false);
      }
    };
    fetchPlans();
  }, []);

  const columns = [
    { field: 'display_name', headerName: 'Plan Name', flex: 1 },
    { field: 'name', headerName: 'Internal Name', width: 140 },
    { field: 'daily_email_limit', headerName: 'Daily Emails', width: 140,
      valueFormatter: (value) => value?.toLocaleString() },
    { field: 'monthly_email_limit', headerName: 'Monthly Emails', width: 160,
      valueFormatter: (value) => value?.toLocaleString() },
    { field: 'domain_limit', headerName: 'Domain Limit', width: 140 },
    { field: 'api_key_limit', headerName: 'API Key Limit', width: 140 },
    { field: 'user_count', headerName: 'Subscribers', width: 130 },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 80,
      sortable: false,
      renderCell: (params) => (
        <IconButton size="small" color="primary" onClick={() => navigate(`/plans/edit/${params.row.id}`)} title="Edit Plan">
          <EditIcon fontSize="small" />
        </IconButton>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader 
        title="Plans Management" 
        subtitle="Manage subscription tiers and limits."
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TableWrapper columns={columns} rows={plans} loading={loading} />
      <SnackbarAlert {...snackbar} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} />
    </Box>
  );
};

export default PlansList;
