import React, { useState, useEffect, useCallback } from 'react';
import { Box, Chip, Alert } from '@mui/material';
import PageHeader from '../../components/PageHeader';
import TableWrapper from '../../components/TableWrapper';
import { systemService } from '../../services/adminService';

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rowCount, setRowCount] = useState(0);
  const [paginationModel, setPaginationModel] = useState({ page: 0, pageSize: 10 });

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const result = await systemService.getAuditLogs({
        limit: paginationModel.pageSize,
        offset: paginationModel.page * paginationModel.pageSize,
      });
      const mapped = (result.logs || []).map(log => ({
        id: log.id,
        timestamp: log.created_at ? new Date(log.created_at).toLocaleString() : '—',
        admin: log.admin_email || 'System (secret)',
        action: log.action,
        target: log.target_type,
        target_id: log.target_id?.substring(0, 8) || '—',
        ipAddress: log.admin_ip,
        authMethod: log.auth_method || 'secret',
      }));
      setLogs(mapped);
      setRowCount(result.total);
    } catch (err) {
      setError(err.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [paginationModel]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const columns = [
    { field: 'timestamp', headerName: 'Timestamp', width: 180 },
    { field: 'admin', headerName: 'Admin', flex: 1, minWidth: 200 },
    { 
      field: 'action', 
      headerName: 'Action', 
      width: 180,
      renderCell: (params) => (
        <Chip label={params.value} size="small" variant="outlined" />
      )
    },
    { field: 'target', headerName: 'Target Type', width: 130 },
    { field: 'target_id', headerName: 'Target ID', width: 120 },
    { field: 'ipAddress', headerName: 'IP Address', width: 140 },
    { field: 'authMethod', headerName: 'Auth', width: 100 },
  ];

  return (
    <Box>
      <PageHeader title="Audit Logs" subtitle="Security and compliance records of all admin actions." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TableWrapper
        columns={columns} rows={logs} loading={loading}
        rowCount={rowCount} paginationModel={paginationModel}
        onPaginationModelChange={setPaginationModel} paginationMode="server"
      />
    </Box>
  );
};

export default AuditLogs;
