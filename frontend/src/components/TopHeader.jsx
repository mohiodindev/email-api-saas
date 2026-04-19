import AppBar from '@mui/material/AppBar'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import MenuIcon from '@mui/icons-material/Menu'
import KeyIcon from '@mui/icons-material/VpnKey'

import { useAuth } from '../contexts/AuthContext'
import { useApiKeys } from '../hooks/useApiKeys'

const TopHeader = ({ onMenuClick, drawerWidth }) => {
  const { user } = useAuth()
  const { activeKey, hasRawKey } = useApiKeys()

  return (
    <AppBar
      position="fixed"
      elevation={0}
      sx={{
        width: { md: `calc(100% - ${drawerWidth}px)` },
        left: { md: `${drawerWidth}px` },
        bgcolor: 'background.paper',
        color: 'text.primary',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Toolbar>
        <IconButton
          color="inherit"
          edge="start"
          onClick={onMenuClick}
          sx={{ mr: 2, display: { md: 'none' } }}
        >
          <MenuIcon />
        </IconButton>
        
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h6" fontWeight={600}>
            Welcome back, {user?.name?.split(' ')[0] || 'User'}!
          </Typography>
        </Box>
        
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {activeKey && (
            <Chip
              icon={<KeyIcon fontSize="small" />}
              label={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Typography variant="caption" color="text.secondary">Active Key:</Typography>
                  <Typography variant="caption" fontFamily="monospace" fontWeight={600}>
                    {activeKey.key_prefix}...
                  </Typography>
                </Box>
              }
              size="small"
              variant="outlined"
              color={hasRawKey ? 'success' : 'warning'}
            />
          )}
        </Box>
      </Toolbar>
    </AppBar>
  )
}

export default TopHeader

