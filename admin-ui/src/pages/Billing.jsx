import { useState, useEffect, useCallback } from 'react';
import {
  Box, Card, CardContent, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, TextField,
  Chip, CircularProgress, Alert, InputAdornment, Grid,
  Tabs, Tab, Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { getBillingStats, listSubscriptions, listInvoices } from '../services/api';
import PageHeader from '../components/shared/PageHeader';

const SUB_STATUS_COLORS = { active: 'success', trialing: 'info', canceled: 'error', past_due: 'warning', incomplete: 'warning' };
const INV_STATUS_COLORS = { paid: 'success', open: 'info', uncollectible: 'error', void: 'default', draft: 'warning' };

function StatCard({ title, value }) {
  return (
    <Card>
      <CardContent sx={{ textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">{title}</Typography>
        <Typography variant="h4" fontWeight={700}>{value ?? '\u2014'}</Typography>
      </CardContent>
    </Card>
  );
}

function BillingSearch({ value, onChange, placeholder }) {
  return (
    <CardContent sx={{ py: 2 }}>
      <TextField
        fullWidth size="small" placeholder={placeholder} value={value}
        onChange={onChange}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }}
      />
    </CardContent>
  );
}

function BillingTable({ loading, columns, rows, emptyMessage, renderRow, total, page, rowsPerPage, onPageChange, onRowsPerPageChange }) {
  if (loading) return <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>;
  return (
    <>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>{columns.map((c) => <TableCell key={c}>{c}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} align="center" sx={{ py: 6 }}>
                  <Typography color="text.secondary">{emptyMessage}</Typography>
                </TableCell>
              </TableRow>
            ) : rows.map(renderRow)}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div" count={total} page={page} onPageChange={onPageChange}
        rowsPerPage={rowsPerPage} onRowsPerPageChange={onRowsPerPageChange}
        rowsPerPageOptions={[10, 25, 50, 100]}
      />
    </>
  );
}

export default function Billing() {
  const [tab, setTab] = useState(0);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [subs, setSubs] = useState([]);
  const [subsTotal, setSubsTotal] = useState(0);
  const [subsPage, setSubsPage] = useState(0);
  const [subsPerPage, setSubsPerPage] = useState(25);
  const [subsSearch, setSubsSearch] = useState('');
  const [subsLoading, setSubsLoading] = useState(false);
  const [invoices, setInvoices] = useState([]);
  const [invTotal, setInvTotal] = useState(0);
  const [invPage, setInvPage] = useState(0);
  const [invPerPage, setInvPerPage] = useState(25);
  const [invSearch, setInvSearch] = useState('');
  const [invLoading, setInvLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setStatsLoading(true);
      try {
        const res = await getBillingStats();
        setStats(res.data.data);
      } catch (err) {
        setError(err.response?.data?.error?.message || 'Failed to load billing stats');
      } finally {
        setStatsLoading(false);
      }
    })();
  }, []);

  const fetchSubs = useCallback(async () => {
    setSubsLoading(true);
    setError('');
    try {
      const params = { limit: subsPerPage, offset: subsPage * subsPerPage };
      if (subsSearch) params.search = subsSearch;
      const res = await listSubscriptions(params);
      setSubs(res.data.data.subscriptions || []);
      setSubsTotal(res.data.data.total || 0);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load subscriptions');
    } finally {
      setSubsLoading(false);
    }
  }, [subsPage, subsPerPage, subsSearch]);

  const fetchInvoices = useCallback(async () => {
    setInvLoading(true);
    setError('');
    try {
      const params = { limit: invPerPage, offset: invPage * invPerPage };
      if (invSearch) params.search = invSearch;
      const res = await listInvoices(params);
      setInvoices(res.data.data.invoices || []);
      setInvTotal(res.data.data.total || 0);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load invoices');
    } finally {
      setInvLoading(false);
    }
  }, [invPage, invPerPage, invSearch]);

  useEffect(() => { if (tab === 0) fetchSubs(); }, [tab, fetchSubs]);
  useEffect(() => { if (tab === 1) fetchInvoices(); }, [tab, fetchInvoices]);

  const refreshCurrent = () => { if (tab === 0) fetchSubs(); else fetchInvoices(); };

  const revenueDisplay = stats?.total_revenue != null
    ? `$${Number(stats.total_revenue).toFixed(2)}`
    : stats?.totalRevenue != null ? `$${Number(stats.totalRevenue).toFixed(2)}` : '$0.00';

  return (
    <Box>
      <PageHeader title="Billing" onRefresh={refreshCurrent} />

      {statsLoading ? (
        <Box display="flex" justifyContent="center" py={4}><CircularProgress /></Box>
      ) : stats && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 6, md: 3 }}><StatCard title="Total Subscriptions" value={stats.total_subscriptions ?? stats.totalSubscriptions ?? 0} /></Grid>
          <Grid size={{ xs: 6, md: 3 }}><StatCard title="Active Subscriptions" value={stats.active_subscriptions ?? stats.activeSubscriptions ?? 0} /></Grid>
          <Grid size={{ xs: 6, md: 3 }}><StatCard title="Total Invoices" value={stats.total_invoices ?? stats.totalInvoices ?? 0} /></Grid>
          <Grid size={{ xs: 6, md: 3 }}><StatCard title="Revenue" value={revenueDisplay} /></Grid>
        </Grid>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, pt: 1 }}>
          <Tab label="Subscriptions" />
          <Tab label="Invoices" />
        </Tabs>

        {tab === 0 && (
          <>
            <BillingSearch value={subsSearch} onChange={(e) => { setSubsSearch(e.target.value); setSubsPage(0); }} placeholder="Search subscriptions..." />
            <BillingTable
              loading={subsLoading}
              columns={['User', 'Plan', 'Status', 'Started', 'Ends']}
              rows={subs}
              emptyMessage="No subscriptions found"
              total={subsTotal} page={subsPage} rowsPerPage={subsPerPage}
              onPageChange={(_, p) => setSubsPage(p)}
              onRowsPerPageChange={(e) => { setSubsPerPage(parseInt(e.target.value, 10)); setSubsPage(0); }}
              renderRow={(s) => (
                <TableRow key={s.id} hover>
                  <TableCell>{s.user_email || s.user_name || '\u2014'}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={s.plan_name || s.plan || '\u2014'} /></TableCell>
                  <TableCell><Chip size="small" color={SUB_STATUS_COLORS[s.status] || 'default'} label={s.status || '\u2014'} /></TableCell>
                  <TableCell>{s.created_at ? new Date(s.created_at).toLocaleDateString() : '\u2014'}</TableCell>
                  <TableCell>{s.current_period_end ? new Date(s.current_period_end).toLocaleDateString() : '\u2014'}</TableCell>
                </TableRow>
              )}
            />
          </>
        )}

        {tab === 1 && (
          <>
            <BillingSearch value={invSearch} onChange={(e) => { setInvSearch(e.target.value); setInvPage(0); }} placeholder="Search invoices..." />
            <BillingTable
              loading={invLoading}
              columns={['Invoice ID', 'User', 'Amount', 'Status', 'Date']}
              rows={invoices}
              emptyMessage="No invoices found"
              total={invTotal} page={invPage} rowsPerPage={invPerPage}
              onPageChange={(_, p) => setInvPage(p)}
              onRowsPerPageChange={(e) => { setInvPerPage(parseInt(e.target.value, 10)); setInvPage(0); }}
              renderRow={(inv) => (
                <TableRow key={inv.id} hover>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{inv.stripe_invoice_id || inv.id}</TableCell>
                  <TableCell>{inv.user_email || inv.user_name || '\u2014'}</TableCell>
                  <TableCell>{inv.amount_due != null ? `$${(inv.amount_due / 100).toFixed(2)}` : inv.amount != null ? `$${Number(inv.amount).toFixed(2)}` : '\u2014'}</TableCell>
                  <TableCell><Chip size="small" color={INV_STATUS_COLORS[inv.status] || 'default'} label={inv.status || '\u2014'} /></TableCell>
                  <TableCell>{inv.created_at ? new Date(inv.created_at).toLocaleDateString() : '\u2014'}</TableCell>
                </TableRow>
              )}
            />
          </>
        )}
      </Card>
    </Box>
  );
}
