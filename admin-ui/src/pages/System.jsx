import { useState, useEffect, useCallback } from 'react';
import {
  Box, Card, CardContent, Grid, Chip,
  CircularProgress, Alert, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, Divider, Typography,
} from '@mui/material';
import { getSystemHealth, getAuditLogs } from '../services/api';
import PageHeader from '../components/shared/PageHeader';
import InfoRow from '../components/shared/InfoRow';

export default function System() {
  const [health, setHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState('');
  const [logs, setLogs] = useState([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsPage, setLogsPage] = useState(0);
  const [logsPerPage, setLogsPerPage] = useState(25);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState('');

  const fetchHealth = async () => {
    setHealthLoading(true);
    setHealthError('');
    try {
      const res = await getSystemHealth();
      setHealth(res.data.data);
    } catch (err) {
      setHealthError(err.response?.data?.error?.message || 'Failed to load system health');
    } finally {
      setHealthLoading(false);
    }
  };

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError('');
    try {
      const res = await getAuditLogs({ limit: logsPerPage, offset: logsPage * logsPerPage });
      setLogs(res.data.data.logs || res.data.data.audit_logs || []);
      setLogsTotal(res.data.data.total || 0);
    } catch (err) {
      setLogsError(err.response?.data?.error?.message || 'Failed to load audit logs');
    } finally {
      setLogsLoading(false);
    }
  }, [logsPage, logsPerPage]);

  useEffect(() => { fetchHealth(); }, []);
  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const getHealthColor = (status) => {
    if (status === 'healthy' || status === 'ok' || status === 'up') return 'success.main';
    if (status === 'degraded' || status === 'warning') return 'warning.main';
    return 'error.main';
  };

  const ACTION_COLORS = { suspend: 'error', activate: 'success', login: 'info', logout: 'default', create: 'primary', delete: 'error', update: 'warning' };

  return (
    <Box>
      <PageHeader title="System" onRefresh={() => { fetchHealth(); fetchLogs(); }} />

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>System Health</Typography>
              <Divider sx={{ mb: 2 }} />
              {healthLoading ? (
                <Box display="flex" justifyContent="center" py={4}><CircularProgress /></Box>
              ) : healthError ? (
                <Alert severity="error">{healthError}</Alert>
              ) : health ? (
                <>
                  <InfoRow label="Status" value={health.status || 'unknown'} color={getHealthColor(health.status)} />
                  <InfoRow label="Uptime" value={health.uptime ? `${Math.floor(health.uptime / 3600)}h ${Math.floor((health.uptime % 3600) / 60)}m` : null} />
                  <InfoRow label="Version" value={health.version} />
                  <InfoRow label="Node Version" value={health.nodeVersion || health.node_version} />
                  <InfoRow label="Memory Used" value={health.memory?.heapUsed ? `${Math.round(health.memory.heapUsed / 1024 / 1024)} MB` : null} />
                  <InfoRow label="Database" value={health.database || health.db} color={getHealthColor(health.database || health.db)} />
                  <InfoRow label="Redis" value={health.redis} color={getHealthColor(health.redis)} />
                </>
              ) : (
                <Typography color="text.secondary">No health data available</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Quick Stats</Typography>
              <Divider sx={{ mb: 2 }} />
              {health ? (
                <>
                  <InfoRow label="Total Users" value={health.counts?.users?.toLocaleString()} />
                  <InfoRow label="Total Emails" value={health.counts?.emails?.toLocaleString()} />
                  <InfoRow label="Total Domains" value={health.counts?.domains?.toLocaleString()} />
                  <InfoRow label="Total Organizations" value={health.counts?.organizations?.toLocaleString()} />
                  <InfoRow label="Active API Keys" value={health.counts?.api_keys?.toLocaleString()} />
                </>
              ) : (
                <Typography color="text.secondary">Loading...</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardContent sx={{ pb: 0 }}>
          <Typography variant="h6">Audit Logs</Typography>
        </CardContent>
        {logsError && <Alert severity="error" sx={{ mx: 2, mt: 1 }}>{logsError}</Alert>}
        {logsLoading ? (
          <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>
        ) : (
          <>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Action</TableCell>
                    <TableCell>Resource</TableCell>
                    <TableCell>Admin</TableCell>
                    <TableCell>IP</TableCell>
                    <TableCell>Date</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                        <Typography color="text.secondary">No audit logs found</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((log) => (
                      <TableRow key={log.id} hover>
                        <TableCell><Chip size="small" color={ACTION_COLORS[log.action] || 'default'} label={log.action || '\u2014'} /></TableCell>
                        <TableCell>
                          {log.resource_type && <Chip size="small" variant="outlined" label={log.resource_type} sx={{ mr: 1 }} />}
                          <Typography variant="body2" component="span" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{log.resource_id || '\u2014'}</Typography>
                        </TableCell>
                        <TableCell>{log.admin_email || log.admin_id || '\u2014'}</TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{log.ip_address || log.ip || '\u2014'}</TableCell>
                        <TableCell>{log.created_at ? new Date(log.created_at).toLocaleString() : '\u2014'}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={logsTotal}
              page={logsPage}
              onPageChange={(_, p) => setLogsPage(p)}
              rowsPerPage={logsPerPage}
              onRowsPerPageChange={(e) => { setLogsPerPage(parseInt(e.target.value, 10)); setLogsPage(0); }}
              rowsPerPageOptions={[10, 25, 50, 100]}
            />
          </>
        )}
      </Card>
    </Box>
  );
}
