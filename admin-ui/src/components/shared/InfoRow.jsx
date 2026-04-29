import { Box, Typography } from '@mui/material';

export default function InfoRow({ label, value, mono, color }) {
  return (
    <Box display="flex" justifyContent="space-between" py={1}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography
        variant="body2"
        fontWeight={500}
        color={color}
        sx={mono ? { fontFamily: 'monospace', fontSize: '0.8rem' } : {}}
      >
        {value || '\u2014'}
      </Typography>
    </Box>
  );
}
