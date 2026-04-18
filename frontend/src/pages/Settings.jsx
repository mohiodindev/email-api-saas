import { useState } from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Grid from '@mui/material/Grid'
import TextField from '@mui/material/TextField'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Stack from '@mui/material/Stack'
import Divider from '@mui/material/Divider'
import Alert from '@mui/material/Alert'
import Paper from '@mui/material/Paper'
import InputAdornment from '@mui/material/InputAdornment'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import Avatar from '@mui/material/Avatar'
import Chip from '@mui/material/Chip'
import LinearProgress from '@mui/material/LinearProgress'

import PersonIcon from '@mui/icons-material/Person'
import VpnKeyIcon from '@mui/icons-material/VpnKey'
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import SaveIcon from '@mui/icons-material/Save'
import EmailIcon from '@mui/icons-material/Email'
import CalendarTodayIcon from '@mui/icons-material/CalendarToday'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'

import { useAuth } from '../contexts/AuthContext'
import { useApiKeys } from '../hooks/useApiKeys'
import { useToast } from '../contexts/ToastContext'
import PageHeader from '../components/common/PageHeader'
import StatusChip from '../components/common/StatusChip'

const formatDate = (val) => val ? new Date(val).toLocaleString() : 'Never'

const TabPanel = ({ children, value, index }) => (
  <Box role="tabpanel" hidden={value !== index} sx={{ pt: 3 }}>
    {value === index && children}
  </Box>
)

const InfoRow = ({ label, value, children }) => (
  <Stack 
    direction={{ xs: 'column', sm: 'row' }} 
    justifyContent="space-between" 
    alignItems={{ xs: 'flex-start', sm: 'center' }}
    spacing={1}
    sx={{ py: 2, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}
  >
    <Typography variant="body2" color="text.secondary" sx={{ minWidth: 180 }}>
      {label}
    </Typography>
    <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
      {children || <Typography variant="body2" fontWeight={500}>{value}</Typography>}
    </Box>
  </Stack>
)

const Settings = () => {
  const { user } = useAuth()
  const { apiKeys, activeKey, rawApiKey, setActiveApiKey, setActiveKey } = useApiKeys()
  const toast = useToast()
  
  const [tabValue, setTabValue] = useState(0)
  const [rawKeyInput, setRawKeyInput] = useState(rawApiKey || '')
  const [showKey, setShowKey] = useState(false)

  const handleSaveRawKey = () => {
    if (!rawKeyInput.trim()) {
      toast.error('Please enter your API key')
      return
    }
    
    if (!rawKeyInput.startsWith('ea_')) {
      toast.error('Invalid API key format. Keys must start with "ea_"')
      return
    }
    
    setActiveApiKey(rawKeyInput.trim())
    toast.success('API key saved. You can now view analytics and logs.')
  }

  const handleClearRawKey = () => {
    setActiveApiKey(null)
    setRawKeyInput('')
    toast.info('API key cleared')
  }

  return (
    <Box>
      <PageHeader title="Settings" subtitle="Manage your account and preferences" />

      <Card sx={{ mb: 0 }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs 
            value={tabValue} 
            onChange={(_, v) => setTabValue(v)}
            variant="scrollable"
            scrollButtons="auto"
          >
            <Tab 
              icon={<PersonIcon />} 
              iconPosition="start" 
              label="Profile" 
              sx={{ minHeight: 56, textTransform: 'none', fontWeight: 500 }}
            />
            <Tab 
              icon={<WorkspacePremiumIcon />} 
              iconPosition="start" 
              label="Plan & Usage" 
              sx={{ minHeight: 56, textTransform: 'none', fontWeight: 500 }}
            />
            <Tab 
              icon={<VpnKeyIcon />} 
              iconPosition="start" 
              label="API Access" 
              sx={{ minHeight: 56, textTransform: 'none', fontWeight: 500 }}
            />
          </Tabs>
        </Box>

        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          {/* Profile Tab */}
          <TabPanel value={tabValue} index={0}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems="center" sx={{ mb: 3 }}>
              <Avatar 
                sx={{ 
                  width: 80, 
                  height: 80, 
                  fontSize: 32, 
                  bgcolor: 'primary.main',
                  fontWeight: 600,
                }}
              >
                {user?.name?.charAt(0)?.toUpperCase()}
              </Avatar>
              <Box sx={{ textAlign: { xs: 'center', sm: 'left' } }}>
                <Typography variant="h5" fontWeight={700}>
                  {user?.name}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  {user?.email}
                </Typography>
                <Stack direction="row" spacing={1} justifyContent={{ xs: 'center', sm: 'flex-start' }}>
                  <StatusChip 
                    status={user?.email_verified ? 'verified' : 'pending'}
                    label={user?.email_verified ? 'Email Verified' : 'Not Verified'}
                  />
                  <StatusChip 
                    status={user?.is_active ? 'active' : 'revoked'}
                    label={user?.is_active ? 'Active' : 'Inactive'}
                  />
                </Stack>
              </Box>
            </Stack>

            <Divider sx={{ mb: 2 }} />

            <Box>
              <InfoRow label="Full Name" value={user?.name || '—'} />
              <InfoRow label="Email Address" value={user?.email || '—'} />
              <InfoRow label="Email Verified">
                <StatusChip 
                  status={user?.email_verified ? 'verified' : 'pending'}
                  label={user?.email_verified ? 'Verified' : 'Not Verified'}
                />
              </InfoRow>
              <InfoRow label="Account Status">
                <StatusChip 
                  status={user?.is_active ? 'active' : 'revoked'}
                  label={user?.is_active ? 'Active' : 'Inactive'}
                />
              </InfoRow>
              <InfoRow 
                label="Member Since" 
                value={user?.created_at ? new Date(user.created_at).toLocaleDateString(undefined, {
                  year: 'numeric', month: 'long', day: 'numeric'
                }) : '—'} 
              />
              <InfoRow 
                label="Last Login" 
                value={formatDate(user?.last_login_at)} 
              />
            </Box>
          </TabPanel>

          {/* Plan & Usage Tab */}
          <TabPanel value={tabValue} index={1}>
            {user?.plan ? (
              <>
                <Paper 
                  variant="outlined" 
                  sx={{ 
                    p: 3, 
                    mb: 3, 
                    background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
                    color: 'white',
                    border: 'none',
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Box>
                      <Typography variant="overline" sx={{ opacity: 0.8 }}>
                        Current Plan
                      </Typography>
                      <Typography variant="h4" fontWeight={700}>
                        {user.plan.display_name}
                      </Typography>
                      <Typography variant="body2" sx={{ opacity: 0.9 }}>
                        Your active subscription
                      </Typography>
                    </Box>
                    <WorkspacePremiumIcon sx={{ fontSize: 64, opacity: 0.3 }} />
                  </Stack>
                </Paper>

                <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                  Plan Limits
                </Typography>
                
                <Grid container spacing={2}>
                  <Grid item xs={6} sm={4} md={3}>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center', height: '100%' }}>
                      <EmailIcon color="primary" sx={{ mb: 1 }} />
                      <Typography variant="h6" fontWeight={700}>
                        {user.plan.daily_email_limit?.toLocaleString()}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Emails / Day
                      </Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={6} sm={4} md={3}>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center', height: '100%' }}>
                      <CalendarTodayIcon color="info" sx={{ mb: 1 }} />
                      <Typography variant="h6" fontWeight={700}>
                        {user.plan.monthly_email_limit?.toLocaleString()}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Emails / Month
                      </Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={6} sm={4} md={3}>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center', height: '100%' }}>
                      <CheckCircleIcon color="success" sx={{ mb: 1 }} />
                      <Typography variant="h6" fontWeight={700}>
                        {user.plan.domain_limit || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Domains
                      </Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={6} sm={4} md={3}>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center', height: '100%' }}>
                      <VpnKeyIcon color="warning" sx={{ mb: 1 }} />
                      <Typography variant="h6" fontWeight={700}>
                        {user.plan.api_key_limit || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        API Keys
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>
              </>
            ) : (
              <Alert severity="info">Plan information not available</Alert>
            )}
          </TabPanel>

          {/* API Access Tab */}
          <TabPanel value={tabValue} index={2}>
            <Stack spacing={3}>
              {/* Raw API Key */}
              <Box>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                  <VpnKeyIcon color="primary" />
                  <Typography variant="h6" fontWeight={600}>
                    Raw API Key Storage
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Required to view analytics and email logs. Your key is stored locally in your browser only.
                </Typography>

                <Alert severity="info" sx={{ mb: 2 }}>
                  The backend only returns your raw API key <strong>once</strong> during creation. 
                  Paste it here to enable analytics and logs features.
                </Alert>
                
                <TextField
                  label="Raw API Key"
                  type={showKey ? 'text' : 'password'}
                  value={rawKeyInput}
                  onChange={(e) => setRawKeyInput(e.target.value)}
                  placeholder="ea_..."
                  fullWidth
                  size="medium"
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton onClick={() => setShowKey(!showKey)} edge="end" size="small">
                          {showKey ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  helperText={
                    rawApiKey 
                      ? '✓ Key is saved. Analytics and logs are enabled.' 
                      : 'No key saved. Add your raw API key to enable analytics.'
                  }
                  sx={{ mb: 2 }}
                />
                
                <Stack direction="row" spacing={1}>
                  <Button
                    variant="contained"
                    startIcon={<SaveIcon />}
                    onClick={handleSaveRawKey}
                    disabled={!rawKeyInput.trim() || rawKeyInput === rawApiKey}
                  >
                    Save Key
                  </Button>
                  {rawApiKey && (
                    <Button 
                      variant="outlined" 
                      color="error"
                      onClick={handleClearRawKey}
                    >
                      Clear Key
                    </Button>
                  )}
                </Stack>
              </Box>

              <Divider />

              {/* Active Key Selector */}
              <Box>
                <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                  Active Display Key
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Select which API key is shown throughout the app (for display purposes only).
                </Typography>

                {apiKeys.length > 0 ? (
                  <>
                    <TextField
                      select
                      label="Selected API Key"
                      value={activeKey?.id || ''}
                      onChange={(e) => {
                        const selected = apiKeys.find(k => k.id === e.target.value)
                        if (selected) {
                          setActiveKey(selected)
                          toast.success(`Switched to: ${selected.key_name}`)
                        }
                      }}
                      fullWidth
                      sx={{ mb: 2 }}
                    >
                      {apiKeys.map((key) => (
                        <MenuItem key={key.id} value={key.id}>
                          <Stack direction="row" alignItems="center" spacing={1} sx={{ width: '100%' }}>
                            <Typography variant="body2">
                              {key.key_name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              ({key.domain_name})
                            </Typography>
                            <Box sx={{ ml: 'auto !important' }}>
                              <StatusChip status={key.status} size="small" />
                            </Box>
                          </Stack>
                        </MenuItem>
                      ))}
                    </TextField>
                    
                    {activeKey && (
                      <Paper variant="outlined" sx={{ p: 2, bgcolor: 'grey.50' }}>
                        <Grid container spacing={2}>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">Name</Typography>
                            <Typography variant="body2" fontWeight={600}>{activeKey.key_name}</Typography>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">Domain</Typography>
                            <Typography variant="body2" fontWeight={600}>{activeKey.domain_name}</Typography>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">Status</Typography>
                            <Box sx={{ mt: 0.5 }}><StatusChip status={activeKey.status} /></Box>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">Key Prefix</Typography>
                            <Typography variant="body2" fontFamily="monospace" fontWeight={600}>
                              {activeKey.key_prefix}...
                            </Typography>
                          </Grid>
                        </Grid>
                      </Paper>
                    )}
                  </>
                ) : (
                  <Alert severity="info">
                    No API keys available. Go to <strong>API Keys</strong> page to create one.
                  </Alert>
                )}
              </Box>
            </Stack>
          </TabPanel>
        </CardContent>
      </Card>
    </Box>
  )
}

export default Settings
