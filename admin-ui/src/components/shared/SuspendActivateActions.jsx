import { Box, Button } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

export default function SuspendActivateActions({ status, onSuspend, onActivate, disabled, children }) {
  return (
    <Box display="flex" gap={2} mt={3}>
      {status === 'active' ? (
        <Button variant="contained" color="error" startIcon={<BlockIcon />} onClick={onSuspend} disabled={disabled}>Suspend</Button>
      ) : (
        <Button variant="contained" color="success" startIcon={<CheckCircleIcon />} onClick={onActivate} disabled={disabled}>Activate</Button>
      )}
      {children}
    </Box>
  );
}
