export const mockEmails = Array.from({ length: 30 }, (_, i) => ({
  id: `MSG-${3000 + i}`,
  recipient: `customer${i + 1}@gmail.com`,
  domain: `company${(i % 15) + 1}.com`,
  status: ['Delivered', 'Bounced', 'Spam', 'Opened', 'Clicked'][Math.floor(Math.random() * 5)],
  provider: ['SendGrid', 'AWS SES', 'Mailgun'][Math.floor(Math.random() * 3)],
  time: new Date(Date.now() - Math.floor(Math.random() * 86400000 * 7)).toISOString().replace('T', ' ').substring(0, 19),
}));
