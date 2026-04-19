import React, { useState, useEffect } from 'react';
import { Box, Chip, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField } from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import SettingsIcon from '@mui/icons-material/Settings';
import DeleteIcon from '@mui/icons-material/Delete';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import { mockProviders } from '../../mock/providers';
import ConfirmDialog from '../../components/dialogs/ConfirmDialog';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { providerSchema } from '../../validation/providerSchema';

const ProviderFormDialog = ({ open, provider, onClose, onSave }) => {
  const { control, handleSubmit, reset, formState: { errors, isValid, isSubmitting } } = useForm({
    resolver: yupResolver(providerSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      api_key: '',
      status: 'Active',
      load_balancing_weight: 1
    }
  });

  useEffect(() => {
    if (provider) {
      reset({
        name: provider.name || '',
        api_key: provider.api_key || 'mock-api-key',
        status: provider.status || 'Active',
        load_balancing_weight: provider.load_balancing_weight || 1
      });
    } else {
      reset({ name: '', api_key: '', status: 'Active', load_balancing_weight: 1 });
    }
  }, [provider, reset, open]);

  const onSubmit = async (data) => {
    // Simulate delay
    await new Promise(resolve => setTimeout(resolve, 500));
    onSave({ ...provider, ...data });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{provider ? 'Edit Provider' : 'Add Provider'}</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)}>
        <DialogContent dividers>
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <TextField {...field} fullWidth margin="normal" label="Provider Name" error={!!errors.name} helperText={errors.name?.message} />
            )}
          />
          <Controller
            name="api_key"
            control={control}
            render={({ field }) => (
              <TextField {...field} fullWidth margin="normal" label="API Key" type="password" error={!!errors.api_key} helperText={errors.api_key?.message} />
            )}
          />
          <Controller
            name="status"
            control={control}
            render={({ field }) => (
              <TextField {...field} fullWidth margin="normal" label="Status" error={!!errors.status} helperText={errors.status?.message} />
            )}
          />
          <Controller
            name="load_balancing_weight"
            control={control}
            render={({ field }) => (
              <TextField {...field} fullWidth margin="normal" label="Routing Weight (1-10)" type="number" error={!!errors.load_balancing_weight} helperText={errors.load_balancing_weight?.message} />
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

const ProvidersList = () => {
  const [providers, setProviders] = useState(mockProviders);
  const [editingProvider, setEditingProvider] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, provider: null });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const showSnackbar = (message, severity = 'success') => setSnackbar({ open: true, message, severity });

  const handleAdd = () => {
    setEditingProvider(null);
    setFormOpen(true);
  };

  const handleEdit = (provider) => {
    setEditingProvider(provider);
    setFormOpen(true);
  };

  const handleSave = (formData) => {
    if (formData.id) {
      setProviders(prev => prev.map(p => p.id === formData.id ? { ...p, ...formData } : p));
      showSnackbar('Provider updated successfully');
    } else {
      const newProvider = { ...formData, id: `prov-${Date.now()}`, api_key_configured: true, sent_today: 0 };
      setProviders(prev => [...prev, newProvider]);
      showSnackbar('Provider added successfully');
    }
    setFormOpen(false);
  };

  const handleDeleteClick = (provider) => {
    setConfirmDialog({ open: true, provider });
  };

  const handleDeleteConfirm = () => {
    setProviders(prev => prev.filter(p => p.id !== confirmDialog.provider.id));
    showSnackbar('Provider deleted successfully');
    setConfirmDialog({ open: false, provider: null });
  };

  const columns = [
    { field: 'name', headerName: 'Provider Name', flex: 1 },
    { 
      field: 'status', 
      headerName: 'Status', 
      width: 130,
      renderCell: (params) => (
        <Chip 
          label={params.value} 
          size="small" 
          color={params.value === 'Active' ? 'success' : 'default'} 
          variant="outlined"
        />
      )
    },
    { field: 'load_balancing_weight', headerName: 'Routing Weight', width: 150 },
    { field: 'sent_today', headerName: 'Sent Today', width: 130 },
    {
      field: 'actions',
      headerName: 'Config',
      width: 140,
      sortable: false,
      renderCell: (params) => (
        <Box>
          <IconButton size="small" color="primary" onClick={() => handleEdit(params.row)} title="Edit Provider">
            <SettingsIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" color="error" onClick={() => handleDeleteClick(params.row)} title="Delete Provider">
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader 
        title="SMTP Providers" 
        subtitle="Manage upstream email delivery providers and routing weights."
        actionText="Add Provider"
        onAction={handleAdd}
      />
      <TableWrapper columns={columns} rows={providers} />

      <ProviderFormDialog 
        open={formOpen} 
        provider={editingProvider} 
        onClose={() => setFormOpen(false)} 
        onSave={handleSave} 
      />

      <ConfirmDialog 
        open={confirmDialog.open} 
        title="Delete Provider" 
        message={`Are you sure you want to delete ${confirmDialog.provider?.name}? Delivery might be impacted.`}
        confirmColor="error"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDialog({ open: false, provider: null })}
      />

      <SnackbarAlert 
        {...snackbar} 
        onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} 
      />
    </Box>
  );
};

export default ProvidersList;
