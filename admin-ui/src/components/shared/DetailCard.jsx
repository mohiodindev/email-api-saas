import { Card, CardContent, Box, Divider, Typography } from '@mui/material';
import StatusChip from './StatusChip';

export default function DetailCard({ title, status, children }) {
  return (
    <Card>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6">{title}</Typography>
          {status && <StatusChip status={status} size="medium" />}
        </Box>
        <Divider sx={{ mb: 2 }} />
        {children}
      </CardContent>
    </Card>
  );
}
