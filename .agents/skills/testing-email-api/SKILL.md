# Testing Email API SaaS

## Overview
This project is a multi-tenant Email API SaaS (Node.js + Express + PostgreSQL). Testing is done via curl (shell-only, no GUI needed).

## Local Environment Setup

### Prerequisites
- PostgreSQL running locally (DB: `email_api_saas`, user: `email_api_user`)
- Node.js v22+
- npm dependencies installed (`npm install`)

### Database
```bash
# Run migrations
npm run migrate up

# Reset if needed
npm run migrate down -- --count 999
npm run migrate up
```

### Mock SMTP Server
The app uses nodemailer for SMTP. In testing, use a local mock SMTP server to avoid external network dependencies:

```bash
# Install smtp-server in /tmp (don't pollute project)
cd /tmp && npm install smtp-server

# Create mock server (/tmp/mock-smtp.js)
const { SMTPServer } = require('smtp-server');
const server = new SMTPServer({
  authOptional: true,
  disabledCommands: ['STARTTLS'],
  onConnect(session, cb) { cb(); },
  onMailFrom(addr, session, cb) { cb(); },
  onRcptTo(addr, session, cb) { cb(); },
  onData(stream, session, cb) {
    stream.on('data', () => {});
    stream.on('end', () => cb());
  },
});
server.listen(2525, () => console.log('Mock SMTP on 2525'));

# Run it
node /tmp/mock-smtp.js &
```

### Starting the Server
```bash
# With mock SMTP
SMTP_HOST=localhost SMTP_PORT=2525 node src/server.js

# Health check
curl -s http://localhost:3000/api/v1/health
```

## Common Testing Patterns

### Test Data Setup Order
1. Register user: `POST /api/v1/auth/register`
2. Verify email: Update DB directly (`UPDATE users SET email_verified=true, verified_at=NOW()`)
3. Add domain: `POST /api/v1/domains` (requires Bearer JWT)
4. Verify domain: Update DB directly (`UPDATE domains SET is_verified=true, spf_status='valid', dkim_status='valid', dmarc_status='valid'`)
5. Create API key: `POST /api/v1/api-keys` (body uses `keyName` not `name`, and `domainId`)
6. Send email: `POST /api/v1/send-email` (uses `X-API-Key` header, not Bearer JWT)

### Auth Patterns
- **JWT Bearer**: Used for user management (auth, domains, API keys)
- **API Key (X-API-Key header)**: Used for email sending and email logs
- API key format: `ea_` prefix + 64 hex chars
- API keys are domain-bound; `from` address must match the key's domain

### Plan Limits (Trial)
- Emails: 100/day, 1000/month
- Max recipients per email: 5
- Domains: 1
- API keys: 1

## Common Gotchas

1. **API key creation field name**: Use `keyName` (not `name`) in request body
2. **SMTP fallback**: If `SMTP_HOST` is empty/unset, the service falls back to Ethereal (external network). Always set `SMTP_HOST=localhost` and `SMTP_PORT=2525` when using mock SMTP
3. **Domain verification for testing**: DNS verification won't work locally. Set `is_verified=true` directly in the database
4. **Email verification for testing**: No email is actually sent in dev. Extract token from DB or set `email_verified=true` directly
5. **Soft deletes**: Domains use `is_active` flag. Deactivated domains don't count toward limits
6. **API key after revoke**: Revoking frees the limit slot; a new key can be created immediately

## Devin Secrets Needed
No external secrets needed — all testing uses local PostgreSQL and mock SMTP.
- DB credentials are in `.env` (defaults: `email_api_user` / `email_api_pass`)
