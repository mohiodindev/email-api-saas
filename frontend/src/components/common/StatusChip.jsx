import Chip from '@mui/material/Chip'

const STATUS_CONFIG = {
  queued: { color: 'info', label: 'Queued' },
  sent: { color: 'default', label: 'Sent' },
  delivered: { color: 'success', label: 'Delivered' },
  bounced: { color: 'error', label: 'Bounced' },
  failed: { color: 'error', label: 'Failed' },
  active: { color: 'success', label: 'Active' },
  revoked: { color: 'error', label: 'Revoked' },
  expired: { color: 'warning', label: 'Expired' },
  verified: { color: 'success', label: 'Verified' },
  pending: { color: 'warning', label: 'Pending' },
  valid: { color: 'success', label: 'Valid' },
  invalid: { color: 'error', label: 'Invalid' },
  not_found: { color: 'default', label: 'Not Found' },
}

const StatusChip = ({ status, label, size = 'small', variant = 'filled' }) => {
  const config = STATUS_CONFIG[status] || { color: 'default', label: status }
  
  return (
    <Chip
      label={label || config.label}
      color={config.color}
      size={size}
      variant={variant}
      sx={{
        fontWeight: 500,
        textTransform: 'capitalize',
      }}
    />
  )
}

export default StatusChip
