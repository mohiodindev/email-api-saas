import React from 'react';
import { Drawer, List, ListItem, ListItemIcon, ListItemText, Divider, Toolbar, Box, ListItemButton } from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import DashboardIcon from '@mui/icons-material/Dashboard';
import PeopleIcon from '@mui/icons-material/People';
import LanguageIcon from '@mui/icons-material/Language';
import EmailIcon from '@mui/icons-material/Email';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import QueueIcon from '@mui/icons-material/Queue';
import SecurityIcon from '@mui/icons-material/Security';

import KeyIcon from '@mui/icons-material/Key';
import InventoryIcon from '@mui/icons-material/Inventory';
import ConnectWithoutContactIcon from '@mui/icons-material/ConnectWithoutContact';
import SettingsIcon from '@mui/icons-material/Settings';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';

const drawerWidth = 260;

const menuItems = [
  { text: 'Dashboard', path: '/', icon: <DashboardIcon /> },
  { text: 'Users', path: '/users', icon: <PeopleIcon /> },
  { text: 'Domains', path: '/domains', icon: <LanguageIcon /> },
  { text: 'Email Logs', path: '/emails', icon: <EmailIcon /> },
  { text: 'API Keys', path: '/api-keys', icon: <KeyIcon /> },
  { divider: true },
  { text: 'Plans', path: '/plans', icon: <InventoryIcon /> },
  { text: 'Providers', path: '/providers', icon: <ConnectWithoutContactIcon /> },
  { divider: true },
  { text: 'System Health', path: '/system/health', icon: <MonitorHeartIcon /> },
  { text: 'Queues', path: '/system/queues', icon: <QueueIcon /> },
  { divider: true },
  { text: 'Settings', path: '/settings', icon: <SettingsIcon /> },
  { text: 'Admin Users', path: '/admin-users', icon: <ManageAccountsIcon /> },
  { text: 'Audit Logs', path: '/audit', icon: <SecurityIcon /> },
];

const Sidebar = ({ open, onClose, isMobile }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const drawerContent = (
    <Box sx={{ overflow: 'auto', mt: 2 }}>
      <List>
        {menuItems.map((item, index) => {
          if (item.divider) return <Divider key={`div-${index}`} sx={{ my: 1 }} />;
          
          const active = location.pathname === item.path;
          
          return (
            <ListItem key={item.text} disablePadding>
              <ListItemButton 
                onClick={() => {
                  navigate(item.path);
                  if (isMobile) onClose();
                }}
                selected={active}
                sx={{
                  mx: 1,
                  borderRadius: 1,
                  mb: 0.5,
                  '&.Mui-selected': {
                    backgroundColor: 'primary.light',
                    color: 'primary.contrastText',
                    '& .MuiListItemIcon-root': {
                      color: 'primary.contrastText',
                    }
                  },
                  '&:hover': {
                    backgroundColor: active ? 'primary.light' : 'action.hover',
                  }
                }}
              >
                <ListItemIcon sx={{ minWidth: 40, color: active ? 'primary.contrastText' : 'text.secondary' }}>
                  {item.icon}
                </ListItemIcon>
                <ListItemText 
                  primary={item.text} 
                  primaryTypographyProps={{ 
                    fontWeight: active ? 'bold' : 'medium' 
                  }} 
                />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>
    </Box>
  );

  return (
    <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
      {isMobile ? (
        <Drawer
          variant="temporary"
          open={open}
          onClose={onClose}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth, backgroundColor: 'background.paper' },
          }}
        >
          <Toolbar />
          {drawerContent}
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth, backgroundColor: 'background.paper', borderRight: '1px solid', borderColor: 'divider' },
          }}
          open
        >
          <Toolbar />
          {drawerContent}
        </Drawer>
      )}
    </Box>
  );
};

export default Sidebar;
