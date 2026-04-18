import React, { useState, useEffect, useCallback } from 'react';
import { Box, Chip, IconButton, Alert } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import ConfirmDialog from '../../components/dialogs/ConfirmDialog';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { userService } from '../../services/adminService';

const UsersList = () => {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rowCount, setRowCount] = useState(0);
  const [paginationModel, setPaginationModel] = useState({ page: 0, pageSize: 10 });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: '', message: '', onConfirm: null, confirmColor: 'primary' });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const showSnackbar = (message, severity = 'success') => {
    setSnackbar({ open: true, message, severity });
  };

  const closeDialog = () => setConfirmDialog(prev => ({ ...prev, open: false }));

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const result = await userService.list({
        limit: paginationModel.pageSize,
        offset: paginationModel.page * paginationModel.pageSize,
      });
      // Map backend fields to UI-friendly row format
      const mapped = result.users.map(u => ({
        id: u.id,
        email: u.email,
        name: u.name,
        plan: u.plan_display_name || u.plan_name || 'None',
        status: u.is_active ? 'Active' : 'Suspended',
        createdAt: u.created_at ? new Date(u.created_at).toLocaleDateString() : '—',
        _raw: u,
      }));
      setUsers(mapped);
      setRowCount(result.total);
    } catch (err) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [paginationModel]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleSuspend = (user) => {
    setConfirmDialog({
      open: true,
      title: 'Suspend User',
      message: `Are you sure you want to suspend ${user.email}? They will lose access to the platform.`,
      confirmColor: 'error',
      onConfirm: async () => {
        try {
          await userService.suspend(user.id);
          showSnackbar('User suspended successfully');
          fetchUsers();
        } catch (err) {
          showSnackbar(err.message || 'Failed to suspend user', 'error');
        }
        closeDialog();
      }
    });
  };

  const handleActivate = async (user) => {
    try {
      await userService.activate(user.id);
      showSnackbar('User activated successfully');
      fetchUsers();
    } catch (err) {
      showSnackbar(err.message || 'Failed to activate user', 'error');
    }
  };

  const columns = [
    { field: 'email', headerName: 'Email', flex: 1, minWidth: 200 },
    { field: 'name', headerName: 'Name', flex: 1, minWidth: 150 },
    { 
      field: 'plan', 
      headerName: 'Plan', 
      width: 130,
      renderCell: (params) => (
        <Chip label={params.value} size="small" color={params.value === 'Enterprise' ? 'secondary' : 'default'} />
      )
    },
    { 
      field: 'status', 
      headerName: 'Status', 
      width: 130,
      renderCell: (params) => (
        <Chip 
          label={params.value} 
          size="small" 
          color={params.value === 'Active' ? 'success' : 'error'} 
          variant="outlined"
        />
      )
    },
    { field: 'createdAt', headerName: 'Created Date', width: 160 },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 120,
      sortable: false,
      renderCell: (params) => {
        const user = params.row;
        return (
          <Box>
            <IconButton size="small" color="primary" title="View Details" onClick={() => navigate(`/users/${user.id}`)}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
            {user.status === 'Active' ? (
              <IconButton size="small" color="warning" title="Suspend User" onClick={() => handleSuspend(user)}>
                <BlockIcon fontSize="small" />
              </IconButton>
            ) : (
              <IconButton size="small" color="success" title="Activate User" onClick={() => handleActivate(user)}>
                <CheckCircleIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        );
      },
    },
  ];

  return (
    <Box>
      <PageHeader 
        title="Users Management" 
        subtitle="Manage platform users, view details, and change statuses."
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TableWrapper
        columns={columns}
        rows={users}
        loading={loading}
        rowCount={rowCount}
        paginationModel={paginationModel}
        onPaginationModelChange={setPaginationModel}
        paginationMode="server"
      />
      
      <ConfirmDialog 
        {...confirmDialog} 
        onCancel={closeDialog} 
      />
      
      <SnackbarAlert 
        {...snackbar} 
        onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} 
      />
    </Box>
  );
};

export default UsersList;
