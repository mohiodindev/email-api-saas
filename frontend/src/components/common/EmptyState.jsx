import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

const EmptyState = ({ icon, title, description, action }) => {
  return (
    <Box
      sx={{
        textAlign: 'center',
        py: 6,
        px: 3,
      }}
    >
      {icon && (
        <Box
          sx={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            bgcolor: 'grey.100',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mx: 'auto',
            mb: 2,
            color: 'text.secondary',
            '& .MuiSvgIcon-root': {
              fontSize: 36,
            },
          }}
        >
          {icon}
        </Box>
      )}
      
      <Typography variant="h6" fontWeight={600} gutterBottom>
        {title}
      </Typography>
      
      {description && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3, maxWidth: 400, mx: 'auto' }}>
          {description}
        </Typography>
      )}
      
      {action}
    </Box>
  )
}

export default EmptyState
