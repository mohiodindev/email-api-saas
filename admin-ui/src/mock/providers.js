export const mockProviders = [
  { id: 'prov-1', name: 'SendGrid', status: 'Active', api_key_configured: true, load_balancing_weight: 50, sent_today: 12500 },
  { id: 'prov-2', name: 'AWS SES', status: 'Active', api_key_configured: true, load_balancing_weight: 30, sent_today: 8300 },
  { id: 'prov-3', name: 'Mailgun', status: 'Inactive', api_key_configured: false, load_balancing_weight: 0, sent_today: 0 },
  { id: 'prov-4', name: 'Postmark', status: 'Active', api_key_configured: true, load_balancing_weight: 20, sent_today: 4100 },
];
