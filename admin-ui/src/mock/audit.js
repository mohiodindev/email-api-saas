export const mockAuditLogs = Array.from({ length: 25 }, (_, i) => ({
  id: `AUD-${4000 + i}`,
  admin: ['superadmin@saas.com', 'support@saas.com', 'billing@saas.com'][Math.floor(Math.random() * 3)],
  action: ['USER_SUSPENDED', 'DOMAIN_VERIFIED', 'SETTING_CHANGED', 'LOGIN', 'REPORT_EXPORTED'][Math.floor(Math.random() * 5)],
  target: `Resource-${Math.floor(Math.random() * 100)}`,
  timestamp: new Date(Date.now() - Math.floor(Math.random() * 86400000 * 3)).toISOString().replace('T', ' ').substring(0, 19),
  ipAddress: `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
  authMethod: ['JWT', 'API_KEY', 'SSO'][Math.floor(Math.random() * 3)],
}));
