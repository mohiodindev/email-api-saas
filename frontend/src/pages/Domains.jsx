import { useEffect, useState, useCallback, useRef } from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Stack from '@mui/material/Stack'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'
import Paper from '@mui/material/Paper'

import AddIcon from '@mui/icons-material/Add'
import VerifiedIcon from '@mui/icons-material/Verified'
import VisibilityIcon from '@mui/icons-material/Visibility'
import RefreshIcon from '@mui/icons-material/Refresh'
import DeleteIcon from '@mui/icons-material/Delete'
import LanguageIcon from '@mui/icons-material/Language'
import DnsIcon from '@mui/icons-material/Dns'

import domainService from '../services/domainService'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/common/PageHeader'
import StatusChip from '../components/common/StatusChip'
import EmptyState from '../components/common/EmptyState'
import ConfirmDialog from '../components/common/ConfirmDialog'
import CopyButton from '../components/common/CopyButton'

const Domains = () => {
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  
  const [domains, setDomains] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [showAddDialog, setShowAddDialog] = useState(false)
  const [showDnsDialog, setShowDnsDialog] = useState(false)
  const [showCreatedDialog, setShowCreatedDialog] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState({ open: false, domainId: null })
  const [selectedDomain, setSelectedDomain] = useState(null)
  const [createdDomain, setCreatedDomain] = useState(null)
  const [newDomainName, setNewDomainName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionLoading, setActionLoading] = useState({})

  const fetchDomains = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await domainService.listDomains()
      setDomains(data?.domains || [])
    } catch (err) {
      toastRef.current.error(err.response?.data?.error?.message || 'Failed to fetch domains')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDomains()
  }, [fetchDomains])

  const handleAddDomain = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const data = await domainService.addDomain(newDomainName)
      setCreatedDomain(data)
      setShowAddDialog(false)
      setShowCreatedDialog(true)
      setNewDomainName('')
      await fetchDomains()
      toast.success('Domain added successfully')
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to add domain')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleVerifyDomain = async (domainId) => {
    setActionLoading((p) => ({ ...p, [`verify-${domainId}`]: true }))
    try {
      await domainService.verifyDomain(domainId)
      toast.success('Domain verified successfully')
      await fetchDomains()
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Verification failed')
    } finally {
      setActionLoading((p) => ({ ...p, [`verify-${domainId}`]: false }))
    }
  }

  const handleCheckDns = async (domainId) => {
    setActionLoading((p) => ({ ...p, [`dns-${domainId}`]: true }))
    try {
      await domainService.checkDnsRecords(domainId)
      toast.success('DNS records checked')
      await fetchDomains()
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'DNS check failed')
    } finally {
      setActionLoading((p) => ({ ...p, [`dns-${domainId}`]: false }))
    }
  }

  const handleDeleteConfirm = async () => {
    const { domainId } = confirmDelete
    if (!domainId) return

    setActionLoading((p) => ({ ...p, [`delete-${domainId}`]: true }))
    try {
      await domainService.deleteDomain(domainId)
      toast.success('Domain deactivated successfully')
      await fetchDomains()
      setConfirmDelete({ open: false, domainId: null })
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to deactivate domain')
    } finally {
      setActionLoading((p) => ({ ...p, [`delete-${domainId}`]: false }))
    }
  }

  const openDnsDialog = async (domain) => {
    try {
      const data = await domainService.getDomain(domain.id)
      setSelectedDomain(data?.domain || domain)
      setShowDnsDialog(true)
    } catch {
      setSelectedDomain(domain)
      setShowDnsDialog(true)
    }
  }

  const getDnsRecords = (domain) => {
    if (!domain) return []
    return [
      { 
        type: 'TXT', 
        label: 'Verification', 
        name: domain.domain_name, 
        value: domain.verification_token 
      },
      { 
        type: 'TXT', 
        label: 'SPF', 
        name: domain.domain_name, 
        value: domain.spf_record 
      },
      { 
        type: 'TXT', 
        label: 'DKIM', 
        name: `${domain.dkim_selector}._domainkey.${domain.domain_name}`, 
        value: domain.dkim_record 
      },
      { 
        type: 'TXT', 
        label: 'DMARC', 
        name: `_dmarc.${domain.domain_name}`, 
        value: domain.dmarc_record 
      },
    ].filter(r => r.value)
  }

  return (
    <Box>
      <PageHeader
        title="Domains"
        subtitle="Manage your verified sending domains"
        actions={
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setShowAddDialog(true)}
          >
            Add Domain
          </Button>
        }
      />

      <Card>
        <CardHeader
          title={<Typography variant="h6" fontWeight={600}>Your Domains</Typography>}
        />
        
        {isLoading ? (
          <Box sx={{ p: 2 }}>
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} variant="rectangular" height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : domains.length === 0 ? (
          <EmptyState
            icon={<LanguageIcon />}
            title="No domains yet"
            description="Add your first domain to start sending emails through the API."
            action={
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => setShowAddDialog(true)}
              >
                Add Your First Domain
              </Button>
            }
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Domain Name</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Verified</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>SPF</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>DKIM</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>DMARC</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {domains.map((domain) => (
                  <TableRow key={domain.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={500}>
                        {domain.domain_name}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <StatusChip status={domain.is_verified ? 'verified' : 'pending'} />
                    </TableCell>
                    <TableCell><StatusChip status={domain.spf_status} /></TableCell>
                    <TableCell><StatusChip status={domain.dkim_status} /></TableCell>
                    <TableCell><StatusChip status={domain.dmarc_status} /></TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                        {!domain.is_verified && (
                          <Tooltip title="Verify Domain">
                            <IconButton
                              size="small"
                              color="success"
                              onClick={() => handleVerifyDomain(domain.id)}
                              disabled={actionLoading[`verify-${domain.id}`]}
                            >
                              <VerifiedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                        <Tooltip title="View DNS Records">
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => openDnsDialog(domain)}
                          >
                            <VisibilityIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Check DNS">
                          <IconButton
                            size="small"
                            color="info"
                            onClick={() => handleCheckDns(domain.id)}
                            disabled={actionLoading[`dns-${domain.id}`]}
                          >
                            <RefreshIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Deactivate">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setConfirmDelete({ open: true, domainId: domain.id })}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Add Domain Dialog */}
      <Dialog open={showAddDialog} onClose={() => setShowAddDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Add New Domain</DialogTitle>
        <Box component="form" onSubmit={handleAddDomain}>
          <DialogContent>
            <TextField
              label="Domain Name"
              placeholder="example.com"
              value={newDomainName}
              onChange={(e) => setNewDomainName(e.target.value)}
              required
              autoFocus
              helperText="Enter the domain you want to send emails from (e.g., yourcompany.com)"
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setShowAddDialog(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={isSubmitting}>
              {isSubmitting ? 'Adding...' : 'Add Domain'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Domain Created Success Dialog */}
      <Dialog 
        open={showCreatedDialog} 
        onClose={() => setShowCreatedDialog(false)} 
        maxWidth="md" 
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 600 }}>Domain Added - Configure DNS</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            Add these DNS records to your domain registrar to verify ownership and ensure email deliverability.
          </Alert>
          
          {createdDomain?.dnsRecords && Object.entries(createdDomain.dnsRecords).map(([key, record]) => (
            <Paper 
              key={key} 
              variant="outlined" 
              sx={{ p: 2, mb: 1.5, bgcolor: 'grey.50' }}
            >
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <Box sx={{ 
                  bgcolor: 'primary.main', 
                  color: 'white', 
                  px: 1, 
                  py: 0.25, 
                  borderRadius: 0.5,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                }}>
                  {record.type}
                </Box>
                <Typography variant="body2" fontWeight={600} textTransform="capitalize">
                  {key}
                </Typography>
              </Stack>
              
              <Typography variant="caption" color="text.secondary" display="block">
                Name: <code>{record.name}</code>
              </Typography>
              
              <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mt: 0.5 }}>
                <Box 
                  component="code" 
                  sx={{ 
                    fontFamily: 'monospace', 
                    fontSize: '0.8rem',
                    bgcolor: 'white',
                    p: 1,
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: 'divider',
                    flexGrow: 1,
                    wordBreak: 'break-all',
                  }}
                >
                  {record.value}
                </Box>
                <CopyButton text={record.value} />
              </Stack>
            </Paper>
          ))}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setShowCreatedDialog(false)} variant="contained">
            Done
          </Button>
        </DialogActions>
      </Dialog>

      {/* DNS Records Dialog */}
      <Dialog 
        open={showDnsDialog} 
        onClose={() => setShowDnsDialog(false)} 
        maxWidth="md" 
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 600 }}>
          DNS Records for {selectedDomain?.domain_name}
        </DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            These DNS records must be configured with your domain registrar.
          </Alert>
          
          {getDnsRecords(selectedDomain).map((record) => (
            <Paper 
              key={record.label} 
              variant="outlined" 
              sx={{ p: 2, mb: 1.5, bgcolor: 'grey.50' }}
            >
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <Box sx={{ 
                  bgcolor: 'primary.main', 
                  color: 'white', 
                  px: 1, 
                  py: 0.25, 
                  borderRadius: 0.5,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                }}>
                  {record.type}
                </Box>
                <Typography variant="body2" fontWeight={600}>
                  {record.label}
                </Typography>
              </Stack>
              
              <Typography variant="caption" color="text.secondary" display="block">
                Name: <code>{record.name}</code>
              </Typography>
              
              <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mt: 0.5 }}>
                <Box 
                  component="code" 
                  sx={{ 
                    fontFamily: 'monospace', 
                    fontSize: '0.8rem',
                    bgcolor: 'white',
                    p: 1,
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: 'divider',
                    flexGrow: 1,
                    wordBreak: 'break-all',
                  }}
                >
                  {record.value}
                </Box>
                <CopyButton text={record.value} />
              </Stack>
            </Paper>
          ))}
          
          {getDnsRecords(selectedDomain).length === 0 && (
            <EmptyState
              icon={<DnsIcon />}
              title="No DNS records available"
              description="DNS records could not be loaded for this domain."
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setShowDnsDialog(false)} variant="contained">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={confirmDelete.open}
        onClose={() => setConfirmDelete({ open: false, domainId: null })}
        onConfirm={handleDeleteConfirm}
        title="Deactivate Domain"
        message="Are you sure you want to deactivate this domain? Any associated API keys will also become unusable."
        confirmText="Deactivate"
        loading={actionLoading[`delete-${confirmDelete.domainId}`]}
      />
    </Box>
  )
}

export default Domains
