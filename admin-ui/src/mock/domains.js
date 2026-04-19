export const mockDomains = Array.from({ length: 15 }, (_, i) => ({
  id: `DOM-${2000 + i}`,
  domainName: `company${i + 1}.com`,
  ownerEmail: `admin@company${i + 1}.com`,
  status: Math.random() > 0.1 ? 'Active' : 'Inactive',
  verified: Math.random() > 0.2,
  createdAt: new Date(Date.now() - Math.floor(Math.random() * 10000000000)).toISOString().split('T')[0],
}));
