export const mockApiKeys = Array.from({ length: 15 }, (_, i) => ({
  id: `AK-${5000 + i}`,
  user_id: `USR-${1000 + (i % 5)}`,
  user_email: `user${(i % 5) + 1}@example.com`,
  domain_id: `DOM-${2000 + (i % 5)}`,
  domain_name: `company${(i % 5) + 1}.com`,
  key_name: `Production Key ${i + 1}`,
  key_prefix: `eak_${Math.random().toString(36).substring(2, 10)}`,
  status: Math.random() > 0.2 ? 'active' : 'revoked',
  last_used_at: new Date(Date.now() - Math.floor(Math.random() * 86400000)).toISOString().replace('T', ' ').substring(0, 19),
  expires_at: new Date(Date.now() + Math.floor(Math.random() * 86400000 * 30)).toISOString().replace('T', ' ').substring(0, 19),
  created_at: new Date(Date.now() - Math.floor(Math.random() * 86400000 * 60)).toISOString().replace('T', ' ').substring(0, 19),
}));
