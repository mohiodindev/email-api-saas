import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import Grid from '@mui/material/Grid'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'
import Chip from '@mui/material/Chip'

import EmailIcon from '@mui/icons-material/Email'
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import SendIcon from '@mui/icons-material/Send'
import InboxIcon from '@mui/icons-material/Inbox'

import { useAuth } from '../contexts/AuthContext'
import { useApiKeys } from '../hooks/useApiKeys'
import analyticsService from '../services/analyticsService'
import PageHeader from '../components/common/PageHeader'
import StatsCard from '../components/common/StatsCard'
import StatusChip from '../components/common/StatusChip'
import EmptyState from '../components/common/EmptyState'

const Dashboard = () => {
  const { user } = useAuth()
  const { activeKey, hasRawKey, rawApiKey } = useApiKeys()
  const [usageStats, setUsageStats] = useState(null)
  const [recentActivity, setRecentActivity] = useState([])
  const [overview, setOverview] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!activeKey || !hasRawKey) {
        setIsLoading(false)
        return
      }

      setIsLoading(true)
      try {
        const [usageData, activityData, overviewData] = await Promise.all([
          analyticsService.getUsageStats().catch(() => null),
          analyticsService.getRecentActivity(10).catch(() => null),
          analyticsService.getOverview().catch(() => null),
        ])

        if (usageData) setUsageStats(usageData.usage)
        if (activityData) setRecentActivity(activityData.activity || [])
        if (overviewData) setOverview(overviewData.overview)
      } catch (err) {
        console.error('Failed to fetch dashboard data:', err)
      } finally {
        setIsLoading(false)
      }
    }

    fetchDashboardData()
  }, [activeKey, hasRawKey])

  const formatTruncate = (val, max) => 
    val && val.length > max ? val.substring(0, max) + '...' : val

  const renderWelcomeAlert = () => {
    if (!activeKey) {
      return (
        <Alert severity="info" sx={{ mb: 3 }}
          action={
            <Button component={RouterLink} to="/api-keys" color="inherit" size="small">
              Create API Key
            </Button>
          }
        >
          Welcome! Create your first API key to start sending emails and view analytics.
        </Alert>
      )
    }
    
    if (!hasRawKey) {
      return (
        <Alert severity="warning" sx={{ mb: 3 }}
          action={
            <Button component={RouterLink} to="/settings" color="inherit" size="small">
              Add Key
            </Button>
          }
        >
          Analytics data requires your raw API key. Please paste it in Settings to see stats.
        </Alert>
      )
    }
    
    return null
  }

  return (
    <Box>
      <PageHeader
        title="Dashboard"
        subtitle={
          user?.plan 
            ? `Plan: ${user.plan.display_name || user.plan.name}` 
            : 'Overview of your email sending'
        }
      />

      {renderWelcomeAlert()}

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? (
            <Skeleton variant="rounded" height={110} />
          ) : (
            <StatsCard
              icon={<EmailIcon />}
              label={`Daily Emails${usageStats?.daily?.limit ? ` / ${usageStats.daily.limit}` : ''}`}
              value={usageStats?.daily?.used || 0}
              color="primary"
              progress={usageStats?.daily?.usagePercent}
            />
          )}
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? (
            <Skeleton variant="rounded" height={110} />
          ) : (
            <StatsCard
              icon={<CalendarMonthIcon />}
              label={`Monthly Emails${usageStats?.monthly?.limit ? ` / ${usageStats.monthly.limit}` : ''}`}
              value={usageStats?.monthly?.used || 0}
              color="info"
              progress={usageStats?.monthly?.usagePercent}
            />
          )}
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? (
            <Skeleton variant="rounded" height={110} />
          ) : (
            <StatsCard
              icon={<CheckCircleIcon />}
              label="Delivery Rate"
              value={`${overview?.deliveryRate?.toFixed(1) || 0}%`}
              subValue={`${overview?.delivered || 0} delivered`}
              color="success"
            />
          )}
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          {isLoading ? (
            <Skeleton variant="rounded" height={110} />
          ) : (
            <StatsCard
              icon={<SendIcon />}
              label="Total Sent"
              value={overview?.total || 0}
              subValue={`${overview?.failed || 0} failed`}
              color="warning"
            />
          )}
        </Grid>
      </Grid>

      <Card>
        <CardHeader 
          title={<Typography variant="h6" fontWeight={600}>Recent Email Activity</Typography>}
          action={
            recentActivity.length > 0 && (
              <Button component={RouterLink} to="/logs" size="small">
                View All
              </Button>
            )
          }
        />
        <Box>
          {isLoading ? (
            <Box sx={{ p: 2 }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} variant="rectangular" height={40} sx={{ mb: 1 }} />
              ))}
            </Box>
          ) : recentActivity.length === 0 ? (
            <EmptyState
              icon={<InboxIcon />}
              title="No emails sent yet"
              description="Start sending emails through the API to see activity here."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>From</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>To</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Subject</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {recentActivity.map((row) => (
                    <TableRow key={row.id} hover>
                      <TableCell>{formatTruncate(row.from_email, 30)}</TableCell>
                      <TableCell>{formatTruncate(row.to_email, 30)}</TableCell>
                      <TableCell>{formatTruncate(row.subject, 40)}</TableCell>
                      <TableCell>
                        <StatusChip status={row.status} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(row.created_at).toLocaleString()}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Box>
      </Card>
    </Box>
  )
}

export default Dashboard
