import React, { useState, useEffect } from 'react';
import { Box, Chip, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, Button, Select, MenuItem, FormControl, InputLabel, TextField, FormHelperText } from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import EditIcon from '@mui/icons-material/Edit';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import KeyIcon from '@mui/icons-material/Key';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import { mockAdminUsers } from '../../mock/adminUsers';
import ConfirmDialog from '../../components/dialogs/ConfirmDialog';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { adminSchema } from '../../validation/adminSchema';

const AdminFormDialog = ({ open, user, onClose, onSave }) => {
  const { control, handleSubmit, reset, formState: { errors, isValid, isSubmitting } } = useForm({
    resolver: yupResolver(adminSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      email: '',
      role: 'viewer'
    }
  });

  useEffect(() => {
    if (user) {
      reset({ name: user.name, email: user.email, role: user.role });
    } else {
      reset({ name: '', email: '', role: 'viewer' });
    }
  }, [user, reset, open]);

  const onSubmit = async (data) => {
    await new Promise(resolve => setTimeout(resolve, 500));
    onSave({ ...user, ...data });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{user ? `Edit Admin - ${user.name}` : 'Invite Admin'}</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)}>
        <DialogContent dividers>
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <TextField {...field} fullWidth margin="normal" label="Name" error={!!errors.name} helperText={errors.name?.message} />
            )}
          />
          <Controller
            name="email"
            control={control}
            render={({ field }) => (
              <TextField {...field} fullWidth margin="normal" label="Email" error={!!errors.email} helperText={errors.email?.message} />
            )}
          />
          <Controller
            name="role"
            control={control}
            render={({ field }) => (
              <FormControl fullWidth margin="normal" error={!!errors.role}>
                <InputLabel>Role</InputLabel>
                <Select {...field} label="Role">
                  <MenuItem value="super_admin">Super Admin</MenuItem>
                  <MenuItem value="support">Support</MenuItem>
                  <MenuItem value="viewer">Viewer</MenuItem>
                </Select>
                {errors.role && <FormHelperText>{errors.role.message}</FormHelperText>}
              </FormControl>
            )}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} color="inherit" disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" variant="contained" color="primary" disabled={!isValid || isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Save'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

const AdminUsersList = () => {
  const [users, setUsers] = useState(mockAdminUsers);
  const [adminDialog, setAdminDialog] = useState({ open: false, user: null });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, user: null, type: '' });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const showSnackbar = (message, severity = 'success') => setSnackbar({ open: true, message, severity });

  const handleAdminSave = (formData) => {
    if (formData.id) {
      setUsers(prev => prev.map(u => u.id === formData.id ? { ...u, ...formData } : u));
      showSnackbar(`Admin updated successfully`);
    } else {
      const newUser = { ...formData, id: `adm-${Date.now()}`, status: 'Active', last_login: 'Never' };
      setUsers(prev => [...prev, newUser]);
      showSnackbar(`Admin invited successfully`);
    }
    setAdminDialog({ open: false, user: null });
  };

  const handleStatusChange = () => {
    const { user, type } = confirmDialog;
    const newStatus = type === 'disable' ? 'Suspended' : 'Active';
    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, status: newStatus } : u));
    showSnackbar(`User ${type}d successfully`);
    setConfirmDialog({ open: false, user: null, type: '' });
  };

  const handleResetPassword = () => {
    showSnackbar('Password reset link sent to user\'s email');
  };

  const columns = [
    { field: 'name', headerName: 'Name', flex: 1 },
    { field: 'email', headerName: 'Email', flex: 1 },
    { 
      field: 'role', 
      headerName: 'Role', 
      width: 140,
      renderCell: (params) => {
        const colors = { super_admin: 'error', support: 'info', viewer: 'default' };
        return <Chip label={params.value} size="small" color={colors[params.value] || 'default'} />;
      }
    },
    { 
      field: 'status', 
      headerName: 'Status', 
      width: 120,
      renderCell: (params) => (
        <Chip label={params.value} size="small" color={params.value === 'Active' ? 'success' : 'error'} variant="outlined" />
      )
    },
    { field: 'last_login', headerName: 'Last Login', width: 160 },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 160,
      sortable: false,
      renderCell: (params) => {
        const user = params.row;
        return (
          <Box>
            <IconButton size="small" color="primary" onClick={() => setAdminDialog({ open: true, user })} title="Edit Admin">
              <EditIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" color="info" onClick={handleResetPassword} title="Reset Password">
              <KeyIcon fontSize="small" />
            </IconButton>
            {user.status === 'Active' ? (
              <IconButton size="small" color="error" onClick={() => setConfirmDialog({ open: true, user, type: 'disable' })} title="Disable Admin">
                <BlockIcon fontSize="small" />
              </IconButton>
            ) : (
              <IconButton size="small" color="success" onClick={() => setConfirmDialog({ open: true, user, type: 'enable' })} title="Enable Admin">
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
        title="Admin Users" 
        subtitle="Manage control plane access and RBAC."
        actionText="Invite Admin"
        onAction={() => setAdminDialog({ open: true, user: null })}
      />
      <TableWrapper columns={columns} rows={users} />

      <AdminFormDialog 
        open={adminDialog.open} 
        user={adminDialog.user} 
        onClose={() => setAdminDialog({ open: false, user: null })} 
        onSave={handleAdminSave} 
      />

      <ConfirmDialog 
        open={confirmDialog.open} 
        title={confirmDialog.type === 'disable' ? 'Disable Admin' : 'Enable Admin'}
        message={`Are you sure you want to ${confirmDialog.type} ${confirmDialog.user?.email}?`}
        confirmColor={confirmDialog.type === 'disable' ? 'error' : 'success'}
        onConfirm={handleStatusChange}
        onCancel={() => setConfirmDialog({ open: false, user: null, type: '' })}
      />

      <SnackbarAlert 
        {...snackbar} 
        onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} 
      />
    </Box>
  );
};

export default AdminUsersList;
