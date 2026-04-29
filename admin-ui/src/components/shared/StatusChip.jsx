import { Chip } from '@mui/material';

const DEFAULT_MAP = {
  active: { color: 'success', label: 'Active' },
  suspended: { color: 'error', label: 'Suspended' },
  inactive: { color: 'warning', label: 'Inactive' },
  verified: { color: 'success', label: 'Verified' },
  pending: { color: 'warning', label: 'Pending' },
  failed: { color: 'error', label: 'Failed' },
  revoked: { color: 'error', label: 'Revoked' },
};

export default function StatusChip({ status, colorMap, size = 'small' }) {
  const map = colorMap || DEFAULT_MAP;
  const cfg = map[status] || { color: 'default', label: status || '\u2014' };
  return <Chip size={size} color={cfg.color} label={cfg.label} />;
}
