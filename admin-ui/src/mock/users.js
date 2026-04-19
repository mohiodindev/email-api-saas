export const mockUsers = Array.from({ length: 20 }, (_, i) => ({
  id: `USR-${1000 + i}`,
  email: `user${i + 1}@example.com`,
  plan: ['Free', 'Pro', 'Enterprise'][Math.floor(Math.random() * 3)],
  status: Math.random() > 0.2 ? 'Active' : 'Suspended',
  createdAt: new Date(Date.now() - Math.floor(Math.random() * 10000000000)).toISOString().split('T')[0],
}));
