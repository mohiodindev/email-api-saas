import { useEffect, useState, useCallback } from 'react'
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
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import Stack from '@mui/material/Stack'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'
import Paper from '@mui/material/Paper'
import Chip from '@mui/material/Chip'

import AddIcon from '@mui/icons-material/Add'
import BlockIcon from '@mui/icons-material/Block'
import VpnKeyIcon from '@mui/icons-material/VpnKey'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'

import apiKeyService from '../services/apiKeyService'
import domainService from '../services/domainService'
import { useApiKeys } from '../hooks/useApiKeys'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/common/PageHeader'
import StatusChip from '../components/common/StatusChip'
import EmptyState from '../components/common/EmptyState'
import ConfirmDialog from '../components/common/ConfirmDialog'
import CopyButton from '../components/common/CopyButton'

const formatDate = (val) => val ? new Date(val).toLocaleString() : 'Never'

const ApiKeys = () => {
  const { apiKeys, createApiKey, revokeApiKey, isLoading, fetchApiKeys } = useApiKeys()
  const toast = useToast()
  
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showKeyDialog, setShowKeyDialog] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState({ open: false, keyId: null })
  const [createdKey, setCreatedKey] = useState(null)
  const [domains, setDomains] = useState([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoadingDomains, setIsLoadingDomains] = useState(false)
  
  const [formData, setFormData] = useState({
    domainId: '',
    keyName: '',
    expiresAt: '',
  })

  const fetchDomains = useCallback(async () => {
    setIsLoadingDomains(true)
    try {
      const data = await domainService.listDomains()
      const verified = (data?.domains || []).filter(d => d.is_verified)
      setDomains(verified)
    } catch (err) {
      toast.error('Failed to fetch domains')
    } finally {
      setIsLoadingDomains(false)
    }
  }, [toast])

  const openCreateDialog = async () => {
    await fetchDomains()
    setShowCreateDialog(true)
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    
    const result = await createApiKey(
      formData.domainId,
      formData.keyName,
      formData.expiresAt ? new Date(formData.expiresAt).toISOString() : null,
    )
    
    setIsSubmitting(false)
    
    if (result.success) {
      setCreatedKey(result.data)
      setShowCreateDialog(false)
      setShowKeyDialog(true)
      setFormData({ domainId: '', keyName: '', expiresAt: '' })
      toast.success('API key created successfully')
    } else {
      toast.error(result.error)
    }
  }

  const handleRevokeConfirm = async () => {
    const result = await revokeApiKey(confirmRevoke.keyId)
    if (result.success) {
      toast.success('API key revoked')
    } else {
      toast.error(result.error)
    }
    setConfirmRevoke({ open: false, keyId: null })
  }

  return (
    <Box>
      <PageHeader
        title="API Keys"
        subtitle="Manage your API keys for sending emails"
        actions={
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreateDialog}
          >
            Create API Key
          </Button>
        }
      />

      <Alert severity="info" sx={{ mb: 3 }}>
        <strong>Important:</strong> API keys are only shown in full once during creation. 
        Store them securely - we only keep a hashed version for security.
      </Alert>

      <Card>
        <CardHeader
          title={<Typography variant="h6" fontWeight={600}>Your API Keys</Typography>}
        />
        
        {isLoading ? (
          <Box sx={{ p: 2 }}>
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} variant="rectangular" height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : apiKeys.length === 0 ? (
          <EmptyState
            icon={<VpnKeyIcon />}
            title="No API keys yet"
            description="Create your first API key to start sending emails through the API."
            action={
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={openCreateDialog}
              >
                Create Your First Key
              </Button>
            }
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Domain</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Key Prefix</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Last Used</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Expires</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {apiKeys.map((key) => (
                  <TableRow key={key.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={500}>{key.key_name}</Typography>
                    </TableCell>
                    <TableCell>{key.domain_name}</TableCell>
                    <TableCell>
                      <Typography variant="caption" fontFamily="monospace">
                        {key.key_prefix}...
                      </Typography>
                    </TableCell>
                    <TableCell><StatusChip status={key.status} /></TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(key.last_used_at)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(key.expires_at)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {key.status === 'active' && (
                        <Button
                          size="small"
                          color="error"
                          startIcon={<BlockIcon fontSize="small" />}
                          onClick={() => setConfirmRevoke({ open: true, keyId: key.id })}
                        >
                          Revoke
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Create API Key Dialog */}
      <Dialog open={showCreateDialog} onClose={() => setShowCreateDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Create New API Key</DialogTitle>
        <Box component="form" onSubmit={handleCreate}>
          <DialogContent>
            <Stack spacing={2.5}>
              {domains.length === 0 && !isLoadingDomains && (
                <Alert severity="warning">
                  You need to add and verify a domain first before creating an API key.
                </Alert>
              )}

              <TextField
                select
                label="Domain"
                value={formData.domainId}
                onChange={(e) => setFormData({ ...formData, domainId: e.target.value })}
                required
                disabled={domains.length === 0}
              >
                <MenuItem value="">
                  <em>Select a verified domain</em>
                </MenuItem>
                {domains.map((domain) => (
                  <MenuItem key={domain.id} value={domain.id}>
                    {domain.domain_name}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Key Name"
                placeholder="Production API Key"
                value={formData.keyName}
                onChange={(e) => setFormData({ ...formData, keyName: e.target.value })}
                required
              />

              <TextField
                label="Expiration Date (Optional)"
                type="datetime-local"
                value={formData.expiresAt}
                onChange={(e) => setFormData({ ...formData, expiresAt: e.target.value })}
                InputLabelProps={{ shrink: true }}
                helperText="Leave blank for a key that never expires"
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setShowCreateDialog(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={isSubmitting || domains.length === 0}>
              {isSubmitting ? 'Creating...' : 'Create Key'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* API Key Created Dialog */}
      <Dialog open={showKeyDialog} onClose={() => setShowKeyDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <WarningAmberIcon color="warning" />
            <span>API Key Created - Save This Key!</span>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            <strong>Important:</strong> This is the only time you will see the full API key. 
            Copy it now and store it securely. We don't store the full key for security reasons.
          </Alert>

          {createdKey?.rawKey && (
            <>
              <Typography variant="body2" fontWeight={600} gutterBottom>
                Your API Key:
              </Typography>
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  bgcolor: 'grey.50',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  mb: 3,
                }}
              >
                <Box
                  component="code"
                  sx={{
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    wordBreak: 'break-all',
                    flexGrow: 1,
                  }}
                >
                  {createdKey.rawKey}
                </Box>
                <CopyButton text={createdKey.rawKey} />
              </Paper>

              <Typography variant="body2" fontWeight={600} gutterBottom>
                Example Usage:
              </Typography>
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  bgcolor: '#1e293b',
                  color: '#e2e8f0',
                  fontFamily: 'monospace',
                  fontSize: '0.8rem',
                  overflowX: 'auto',
                }}
              >
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
{`curl -X POST http://localhost:3000/api/v1/send-email \\
  -H "X-API-Key: ${createdKey.rawKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "from": "noreply@yourdomain.com",
    "to": "recipient@example.com",
    "subject": "Hello",
    "text": "Email body"
  }'`}
                </pre>
              </Paper>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setShowKeyDialog(false)} variant="contained">
            I've Saved It
          </Button>
        </DialogActions>
      </Dialog>

      {/* Revoke Confirmation */}
      <ConfirmDialog
        open={confirmRevoke.open}
        onClose={() => setConfirmRevoke({ open: false, keyId: null })}
        onConfirm={handleRevokeConfirm}
        title="Revoke API Key"
        message="Are you sure you want to revoke this API key? This action cannot be undone, and any applications using this key will stop working immediately."
        confirmText="Revoke Key"
      />
    </Box>
  )
}

export default ApiKeys
