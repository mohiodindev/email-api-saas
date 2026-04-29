import { Box, Typography, IconButton, Tooltip } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

export default function DetailHeader({ title, backTo, onBack, children }) {
  return (
    <Box display="flex" alignItems="center" gap={2} mb={3}>
      <Tooltip title={backTo ? `Back to ${backTo}` : 'Go back'}>
        <IconButton onClick={onBack}>
          <ArrowBackIcon />
        </IconButton>
      </Tooltip>
      <Typography variant="h4">{title}</Typography>
      {children}
    </Box>
  );
}
