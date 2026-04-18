import { useEffect, useState, useCallback } from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import CardContent from '@mui/material/CardContent'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TablePagination from '@mui/material/TablePagination'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'
import Grid from '@mui/material/Grid'
import Typography from '@mui/material/Typography'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'

import InboxIcon from '@mui/icons-material/Inbox'
import FilterListIcon from '@mui/icons-material/FilterList'
import ClearIcon from '@mui/icons-material/Clear'

import emailLogService from '../services/emailLogService'
import domainService from '../services/domainService'
import { useApiKeys } from '../hooks/useApiKeys'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/common/PageHeader'
import StatusChip from '../components/common/StatusChip'
import EmptyState from '../components/common/EmptyState'

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'queued', label: 'Queued' },
  { value: 'sent', label: 'Sent' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'bounced', label: 'Bounced' },
  { value: 'failed', label: 'Failed' },
]

const EmailLogs = () => {
  const { activeKey, hasRawKey } = useApiKeys()
  const toast = useToast()
  
  const [logs, setLogs] = useState([])
  const [domains, setDomains] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [filters, setFilters] = useState({
    status: '',
    domainId: '',
    limit: 25,
    offset: 0,
  })
  const [total, setTotal] = useState(0)

  useEffect(() => {
    const fetchDomains = async () => {
      try {
        const data = await domainService.listDomains()
        setDomains(data?.domains || [])
      } catch (err) {
        console.error('Failed to fetch domains:', err)
      }
    }
    fetchDomains()
  }, [])

  const fetchLogs = useCallback(async () => {
    if (!hasRawKey) {
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    try {
      const data = await emailLogService.listEmailLogs(filters)
      setLogs(data?.emailLogs || [])
      setTotal(data?.meta?.total || 0)
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to fetch email logs')
    } finally {
      setIsLoading(false)
    }
  }, [filters, hasRawKey, toast])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  const handleChangePage = (_event, newPage) => {
    setFilters({ ...filters, offset: newPage * filters.limit })
  }

  const handleChangeRowsPerPage = (event) => {
    setFilters({ ...filters, limit: parseInt(event.target.value, 10), offset: 0 })
  }

  const handleFilterChange = (key, value) => {
    setFilters({ ...filters, [key]: value, offset: 0 })
  }

  const clearFilters = () => {
    setFilters({ status: '', domainId: '', limit: filters.limit, offset: 0 })
  }

  const currentPage = Math.floor(filters.offset / filters.limit)

  const formatTruncate = (val, max) => 
    val && val.length > max ? val.substring(0, max) + '...' : val

  if (!hasRawKey) {
    return (
      <Box>
        <PageHeader title="Email Logs" subtitle="View and track all your sent emails" />
        <Alert severity="warning">
          Email logs require your raw API key. Please paste it in <strong>Settings</strong> to view logs.
        </Alert>
      </Box>
    )
  }

  return (
    <Box>
      <PageHeader title="Email Logs" subtitle="View and track all your sent emails" />

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={4}>
              <TextField
                select
                label="Status"
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                size="small"
                fullWidth
              >
                {STATUS_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            
            <Grid item xs={12} md={4}>
              <TextField
                select
                label="Domain"
                value={filters.domainId}
                onChange={(e) => handleFilterChange('domainId', e.target.value)}
                size="small"
                fullWidth
              >
                <MenuItem value="">All Domains</MenuItem>
                {domains.map((domain) => (
                  <MenuItem key={domain.id} value={domain.id}>{domain.domain_name}</MenuItem>
                ))}
              </TextField>
            </Grid>
            
            <Grid item xs={12} md={4}>
              <Button
                fullWidth
                variant="outlined"
                startIcon={<ClearIcon />}
                onClick={clearFilters}
                disabled={!filters.status && !filters.domainId}
              >
                Clear Filters
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title={<Typography variant="h6" fontWeight={600}>Email Logs</Typography>}
          subheader={total > 0 ? `Total: ${total} emails` : null}
        />
        
        {isLoading ? (
          <Box sx={{ p: 2 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} variant="rectangular" height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<InboxIcon />}
            title="No email logs found"
            description="Send some emails through the API to see them here."
          />
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>From</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>To</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Subject</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Domain</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Sent At</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.map((log) => {
                    const emails = log.to_email.split(',').map(e => e.trim())
                    const toDisplay = emails.length === 1 
                      ? formatTruncate(emails[0], 25) 
                      : `${formatTruncate(emails[0], 20)} +${emails.length - 1} more`
                    
                    return (
                      <TableRow key={log.id} hover>
                        <TableCell>{formatTruncate(log.from_email, 25)}</TableCell>
                        <TableCell>{toDisplay}</TableCell>
                        <TableCell>{formatTruncate(log.subject, 40)}</TableCell>
                        <TableCell>{log.domain_name}</TableCell>
                        <TableCell><StatusChip status={log.status} /></TableCell>
                        <TableCell>
                          <Typography variant="caption" color="text.secondary">
                            {new Date(log.created_at).toLocaleString()}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            
            <TablePagination
              component="div"
              count={total}
              page={currentPage}
              onPageChange={handleChangePage}
              rowsPerPage={filters.limit}
              onRowsPerPageChange={handleChangeRowsPerPage}
              rowsPerPageOptions={[10, 25, 50, 100]}
            />
          </>
        )}
      </Card>
    </Box>
  )
}

export default EmailLogs
