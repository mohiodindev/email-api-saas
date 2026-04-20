import { useState, useEffect } from 'react';
import {
  Box, Grid, Card, CardContent, Typography, CircularProgress,
  Alert, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, FormControl, InputLabel, Select, MenuItem,
} from '@mui/material';
import PeopleIcon from '@mui/icons-material/People';
import EmailIcon from '@mui/icons-material/Email';
import DnsIcon from '@mui/icons-material/Dns';
import VpnKeyIcon from '@mui/icons-material/VpnKey';
import BlockIcon from '@mui/icons-material/Block';
import MailboxIcon from '@mui/icons-material/Inbox';
import BusinessIcon from '@mui/icons-material/Business';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts';
import { getStatsOverview, getDailyVolume, getTopSenders } from '../services/api';

function StatCard({ title, value, subtitle, icon, color = 'primary.main' }) {
  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Box display="flex" justifyContent="space-between" alignItems="flex-start">
          <Box>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              {title}
            </Typography>
            <Typography variant="h4" fontWeight={700}>
              {value?.toLocaleString() ?? '—'}
            </Typography>
            {subtitle && (
              <Typography variant="caption" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>
          <Box
            sx={{
              bgcolor: `${color}15`,
              borderRadius: 2,
              p: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [dailyVolume, setDailyVolume] = useState([]);
  const [topSenders, setTopSenders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [volumeDays, setVolumeDays] = useState(30);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError('');
      try {
        const [statsRes, volumeRes, sendersRes] = await Promise.all([
          getStatsOverview(),
          getDailyVolume(volumeDays),
          getTopSenders(10, volumeDays),
        ]);
        setStats(statsRes.data.data);
        setDailyVolume(volumeRes.data.data.daily_volume || []);
        setTopSenders(sendersRes.data.data.top_senders || []);
      } catch (err) {
        setError(err.response?.data?.error?.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [volumeDays]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" py={8}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  const { users, emails, domains, api_keys, suppressions, mailboxes, organizations } = stats;

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Dashboard
      </Typography>

      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Total Users"
            value={users.total_users}
            subtitle={`${users.active_users} active, ${users.new_users_7d} new this week`}
            icon={<PeopleIcon sx={{ color: 'primary.main' }} />}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Emails Sent"
            value={emails.total_emails}
            subtitle={`${emails.last_24h} last 24h, ${emails.bounce_rate_pct}% bounce rate`}
            icon={<EmailIcon sx={{ color: 'success.main' }} />}
            color="success.main"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Domains"
            value={domains.total_domains}
            subtitle={`${domains.verified} verified, ${domains.active} active`}
            icon={<DnsIcon sx={{ color: 'info.main' }} />}
            color="info.main"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="API Keys"
            value={api_keys.total_keys}
            subtitle={`${api_keys.active_keys} active, ${api_keys.revoked_keys} revoked`}
            icon={<VpnKeyIcon sx={{ color: 'warning.main' }} />}
            color="warning.main"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Suppressions"
            value={suppressions.total_suppressed}
            subtitle={`${suppressions.bounces} bounce, ${suppressions.complaints} complaint`}
            icon={<BlockIcon sx={{ color: 'error.main' }} />}
            color="error.main"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Mailboxes"
            value={mailboxes.total_mailboxes}
            subtitle={`${mailboxes.active_mailboxes} active`}
            icon={<MailboxIcon sx={{ color: 'secondary.main' }} />}
            color="secondary.main"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Organizations"
            value={organizations.total_organizations}
            subtitle={`${organizations.active_organizations} active`}
            icon={<BusinessIcon sx={{ color: 'primary.dark' }} />}
            color="primary.dark"
          />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Card>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6">Email Volume</Typography>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel>Period</InputLabel>
                  <Select
                    value={volumeDays}
                    label="Period"
                    onChange={(e) => setVolumeDays(e.target.value)}
                  >
                    <MenuItem value={7}>7 days</MenuItem>
                    <MenuItem value={14}>14 days</MenuItem>
                    <MenuItem value={30}>30 days</MenuItem>
                    <MenuItem value={90}>90 days</MenuItem>
                  </Select>
                </FormControl>
              </Box>
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={[...dailyVolume].reverse()}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d) => new Date(d).toLocaleDateString('en', { month: 'short', day: 'numeric' })}
                  />
                  <YAxis />
                  <Tooltip
                    labelFormatter={(d) => new Date(d).toLocaleDateString()}
                  />
                  <Legend />
                  <Area type="monotone" dataKey="delivered" stackId="1" stroke="#4caf50" fill="#4caf5060" name="Delivered" />
                  <Area type="monotone" dataKey="bounced" stackId="1" stroke="#f44336" fill="#f4433660" name="Bounced" />
                  <Area type="monotone" dataKey="failed" stackId="1" stroke="#ff9800" fill="#ff980060" name="Failed" />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} lg={4}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Top Senders
              </Typography>
              {topSenders.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                  No sending activity in this period
                </Typography>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>User</TableCell>
                        <TableCell align="right">Sent</TableCell>
                        <TableCell align="right">Bounced</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {topSenders.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell>
                            <Typography variant="body2" noWrap sx={{ maxWidth: 150 }}>
                              {s.name || s.email}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">{s.total_sent}</TableCell>
                          <TableCell align="right">
                            <Chip
                              label={s.bounced}
                              size="small"
                              color={s.bounced > 0 ? 'error' : 'default'}
                              variant="outlined"
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
