import { useEffect, useState, useCallback } from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import CardContent from '@mui/material/CardContent'
import Grid from '@mui/material/Grid'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Stack from '@mui/material/Stack'
import Alert from '@mui/material/Alert'

import BarChartIcon from '@mui/icons-material/BarChart'

import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts'

import analyticsService from '../services/analyticsService'
import { useApiKeys } from '../hooks/useApiKeys'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/common/PageHeader'
import StatsCard from '../components/common/StatsCard'
import StatusChip from '../components/common/StatusChip'
import EmptyState from '../components/common/EmptyState'

const CHART_COLORS = {
  queued: '#3b82f6',
  sent: '#9ca3af',
  delivered: '#10b981',
  bounced: '#f59e0b',
  failed: '#ef4444',
}

const Analytics = () => {
  const { hasRawKey } = useApiKeys()
  const toast = useToast()
  
  const [overview, setOverview] = useState(null)
  const [dailyStats, setDailyStats] = useState([])
  const [domainStats, setDomainStats] = useState([])
  const [dateRange, setDateRange] = useState({ startDate: '', endDate: '' })
  const [isLoading, setIsLoading] = useState(true)

  const fetchAnalytics = useCallback(async () => {
    if (!hasRawKey) {
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    try {
      const params = {}
      if (dateRange.startDate) params.startDate = dateRange.startDate
      if (dateRange.endDate) params.endDate = dateRange.endDate

      const [overviewData, dailyData, domainData] = await Promise.all([
        analyticsService.getOverview(params).catch(() => null),
        analyticsService.getDailyStats({ days: 30 }).catch(() => null),
        analyticsService.getDomainStats(params).catch(() => null),
      ])

      if (overviewData) setOverview(overviewData.overview)
      if (dailyData) setDailyStats(dailyData.stats?.days || [])
      if (domainData) setDomainStats(domainData.domains || [])
    } catch (err) {
      toast.error('Failed to fetch analytics data')
    } finally {
      setIsLoading(false)
    }
  }, [dateRange, hasRawKey, toast])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  const statusData = overview ? [
    { name: 'Queued', value: overview.queued, fill: CHART_COLORS.queued },
    { name: 'Sent', value: overview.sent, fill: CHART_COLORS.sent },
    { name: 'Delivered', value: overview.delivered, fill: CHART_COLORS.delivered },
    { name: 'Bounced', value: overview.bounced, fill: CHART_COLORS.bounced },
    { name: 'Failed', value: overview.failed, fill: CHART_COLORS.failed },
  ].filter(item => item.value > 0) : []

  if (!hasRawKey) {
    return (
      <Box>
        <PageHeader title="Analytics" subtitle="Email performance insights and statistics" />
        <Alert severity="warning">
          Analytics require your raw API key. Please paste it in <strong>Settings</strong> to view analytics.
        </Alert>
      </Box>
    )
  }

  return (
    <Box>
      <PageHeader
        title="Analytics"
        subtitle="Email performance insights and statistics"
        actions={
          <Stack direction="row" spacing={1}>
            <TextField
              type="date"
              label="Start Date"
              value={dateRange.startDate}
              onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
              size="small"
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              type="date"
              label="End Date"
              value={dateRange.endDate}
              onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
              size="small"
              InputLabelProps={{ shrink: true }}
            />
          </Stack>
        }
      />

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? <Skeleton variant="rounded" height={110} /> : (
            <Card>
              <CardContent sx={{ textAlign: 'center', p: 2.5 }}>
                <Typography variant="caption" color="text.secondary">Total Emails</Typography>
                <Typography variant="h4" fontWeight={700}>{overview?.total || 0}</Typography>
              </CardContent>
            </Card>
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? <Skeleton variant="rounded" height={110} /> : (
            <Card>
              <CardContent sx={{ textAlign: 'center', p: 2.5 }}>
                <Typography variant="caption" color="text.secondary">Delivery Rate</Typography>
                <Typography variant="h4" fontWeight={700} color="success.main">
                  {overview?.deliveryRate?.toFixed(1) || 0}%
                </Typography>
              </CardContent>
            </Card>
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? <Skeleton variant="rounded" height={110} /> : (
            <Card>
              <CardContent sx={{ textAlign: 'center', p: 2.5 }}>
                <Typography variant="caption" color="text.secondary">Bounce Rate</Typography>
                <Typography variant="h4" fontWeight={700} color="warning.main">
                  {overview?.bounceRate?.toFixed(1) || 0}%
                </Typography>
              </CardContent>
            </Card>
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? <Skeleton variant="rounded" height={110} /> : (
            <Card>
              <CardContent sx={{ textAlign: 'center', p: 2.5 }}>
                <Typography variant="caption" color="text.secondary">Failure Rate</Typography>
                <Typography variant="h4" fontWeight={700} color="error.main">
                  {overview?.failureRate?.toFixed(1) || 0}%
                </Typography>
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} lg={8}>
          <Card sx={{ height: '100%' }}>
            <CardHeader
              title={<Typography variant="h6" fontWeight={600}>Daily Volume (Last 30 Days)</Typography>}
            />
            <CardContent>
              <Box sx={{ height: 300 }}>
                {isLoading ? (
                  <Skeleton variant="rectangular" height={280} />
                ) : dailyStats.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dailyStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(val) => new Date(val).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        style={{ fontSize: 12 }}
                      />
                      <YAxis style={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="total" stroke="#3b82f6" name="Total" strokeWidth={2} />
                      <Line type="monotone" dataKey="delivered" stroke="#10b981" name="Delivered" strokeWidth={2} />
                      <Line type="monotone" dataKey="bounced" stroke="#f59e0b" name="Bounced" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    icon={<BarChartIcon />}
                    title="No data available"
                    description="Send some emails to see trends"
                  />
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} lg={4}>
          <Card sx={{ height: '100%' }}>
            <CardHeader
              title={<Typography variant="h6" fontWeight={600}>Status Distribution</Typography>}
            />
            <CardContent>
              <Box sx={{ height: 300 }}>
                {isLoading ? (
                  <Skeleton variant="rectangular" height={280} />
                ) : statusData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={90}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {statusData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    icon={<BarChartIcon />}
                    title="No data"
                    description="No emails sent yet"
                  />
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardHeader
          title={<Typography variant="h6" fontWeight={600}>Domain Performance</Typography>}
        />
        {isLoading ? (
          <Box sx={{ p: 2 }}>
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} variant="rectangular" height={40} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : domainStats.length === 0 ? (
          <EmptyState
            icon={<BarChartIcon />}
            title="No domain statistics"
            description="Send emails through your domains to see performance metrics"
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Domain</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Total</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Delivered</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Bounced</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Failed</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Delivery Rate</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {domainStats.map((d) => (
                  <TableRow key={d.domainId} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={500}>{d.domainName}</Typography>
                    </TableCell>
                    <TableCell>{d.total}</TableCell>
                    <TableCell>{d.delivered}</TableCell>
                    <TableCell>{d.bounced}</TableCell>
                    <TableCell>{d.failed}</TableCell>
                    <TableCell>
                      <StatusChip 
                        status={d.deliveryRate > 90 ? 'delivered' : d.deliveryRate > 70 ? 'pending' : 'failed'}
                        label={`${d.deliveryRate.toFixed(1)}%`}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Box>
  )
}

export default Analytics
