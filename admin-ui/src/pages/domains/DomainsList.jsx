import React, { useState, useEffect, useCallback } from 'react';
import { Box, Chip, IconButton, Alert } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VerifiedIcon from '@mui/icons-material/Verified';
import GppBadIcon from '@mui/icons-material/GppBad';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import ConfirmDialog from '../../components/dialogs/ConfirmDialog';
import SnackbarAlert from '../../components/feedback/SnackbarAlert';
import { domainService } from '../../services/adminService';

const DomainsList = () => {
  const [domains, setDomains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rowCount, setRowCount] = useState(0);
  const [paginationModel, setPaginationModel] = useState({ page: 0, pageSize: 10 });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: '', message: '', onConfirm: null, confirmColor: 'primary' });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const showSnackbar = (message, severity = 'success') => setSnackbar({ open: true, message, severity });
  const closeDialog = () => setConfirmDialog(prev => ({ ...prev, open: false }));

  const fetchDomains = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const result = await domainService.list({
        limit: paginationModel.pageSize,
        offset: paginationModel.page * paginationModel.pageSize,
      });
      const mapped = result.domains.map(d => ({
        id: d.id,
        domainName: d.domain_name,
        ownerEmail: d.user_email,
        status: d.is_active ? 'Active' : 'Suspended',
        verified: d.is_verified,
        createdAt: d.created_at ? new Date(d.created_at).toLocaleDateString() : '—',
        _raw: d,
      }));
      setDomains(mapped);
      setRowCount(result.total);
    } catch (err) {
      setError(err.message || 'Failed to load domains');
    } finally {
      setLoading(false);
    }
  }, [paginationModel]);

  useEffect(() => { fetchDomains(); }, [fetchDomains]);

  const handleVerify = async (domain) => {
    try {
      await domainService.forceVerify(domain.id);
      showSnackbar('Domain force-verified successfully');
      fetchDomains();
    } catch (err) {
      showSnackbar(err.message || 'Failed to verify domain', 'error');
    }
  };

  const handleSuspend = (domain) => {
    setConfirmDialog({
      open: true,
      title: 'Suspend Domain',
      message: `Are you sure you want to suspend ${domain.domainName}? Emails from this domain will stop sending.`,
      confirmColor: 'error',
      onConfirm: async () => {
        try {
          await domainService.suspend(domain.id);
          showSnackbar('Domain suspended');
          fetchDomains();
        } catch (err) {
          showSnackbar(err.message || 'Failed to suspend domain', 'error');
        }
        closeDialog();
      }
    });
  };

  const columns = [
    { field: 'domainName', headerName: 'Domain Name', flex: 1, minWidth: 200 },
    { field: 'ownerEmail', headerName: 'Owner Email', flex: 1, minWidth: 200 },
    { 
      field: 'status', 
      headerName: 'Status', 
      width: 130,
      renderCell: (params) => (
        <Chip label={params.value} size="small" color={params.value === 'Active' ? 'success' : 'error'} variant="outlined" />
      )
    },
    {
      field: 'verified',
      headerName: 'Verified',
      width: 120,
      renderCell: (params) => (
        params.value ? <VerifiedIcon color="success" /> : <GppBadIcon color="error" />
      )
    },
    { field: 'createdAt', headerName: 'Created Date', width: 160 },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 140,
      sortable: false,
      renderCell: (params) => {
        const domain = params.row;
        return (
          <Box>
            {!domain.verified && (
              <IconButton size="small" color="success" title="Force Verify" onClick={() => handleVerify(domain)}>
                <CheckCircleIcon fontSize="small" />
              </IconButton>
            )}
            {domain.status === 'Active' && (
              <IconButton size="small" color="error" title="Suspend Domain" onClick={() => handleSuspend(domain)}>
                <BlockIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        );
      },
    },
  ];

  return (
    <Box>
      <PageHeader title="Domains" subtitle="Manage sender domains and verification status." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TableWrapper
        columns={columns} rows={domains} loading={loading}
        rowCount={rowCount} paginationModel={paginationModel}
        onPaginationModelChange={setPaginationModel} paginationMode="server"
      />
      <ConfirmDialog {...confirmDialog} onCancel={closeDialog} />
      <SnackbarAlert {...snackbar} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} />
    </Box>
  );
};

export default DomainsList;
