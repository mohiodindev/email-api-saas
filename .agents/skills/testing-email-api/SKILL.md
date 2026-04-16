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
# Email API SaaS — Testing Skill

## Overview
This skill covers end-to-end testing of the email-api-saas application via curl commands against a local server.

## Devin Secrets Needed
- None required (uses local PostgreSQL with dev credentials)

## Environment Setup

1. **Start PostgreSQL** (usually already running)
2. **Start mock SMTP server** on port 2525:
   ```bash
   # Create /tmp/mock-smtp.js with smtp-server package
   # Accepts all mail, logs to console
   fuser -k 2525/tcp 2>/dev/null; sleep 1 && node /tmp/mock-smtp.js
   ```
3. **Start app server**:
   ```bash
   SMTP_HOST=localhost SMTP_PORT=2525 SMTP_SECURE=false npm run dev
   ```
4. **Verify**: `curl http://localhost:3000/api/v1/health`

## Test Data Setup Flow

For a full test run, create test data in this order:
1. Register user: `POST /api/v1/auth/register`
2. Verify email: Get token from DB, `GET /api/v1/auth/verify/:token`
3. Login: `POST /api/v1/auth/login` → save JWT token
4. Add domain: `POST /api/v1/domains` (with Bearer token)
5. Force-verify domain in DB: `UPDATE domains SET is_verified = true`
6. Create API key: `POST /api/v1/api-keys` (with Bearer token) → save raw key (shown only once)
7. Send emails: `POST /api/v1/send-email` (with X-API-Key header)
8. Test analytics: `GET /api/v1/analytics/*` (with X-API-Key header)
9. Test webhooks: `POST /api/v1/webhooks/email-status` (no auth needed)

## Key Testing Patterns

### Auth Endpoints (Phase 3)
- All auth routes are public except `GET /api/v1/auth/profile` (requires Bearer JWT)
- Verification tokens are hashed in DB — retrieve unhashed token from the verification URL or test with direct DB query
- Password reset tokens expire in 1 hour

### Domain Endpoints (Phase 4)
- Trial plan: 1 domain limit. Deactivated domains should NOT count toward limit
- Domain verification requires real DNS — for testing, force-verify via DB update
- Blocked providers list: gmail.com, yahoo.com, outlook.com, etc.

### API Key Endpoints (Phase 5)
- Key format: `ea_` + 64 hex chars (67 total)
- Raw key shown only once on creation — save immediately
- Keys are domain-bound — domain must be verified AND active
- Trial plan: 1 key limit. Revoking a key frees the slot

### Email Sending (Phase 6)
- `from` address domain must match the API key's bound domain (DOMAIN_MISMATCH error)
- Trial limits: 100/day, 1000/month, 5 max recipients
- SMTP transporter: Ensure `SMTP_HOST=localhost` is set to use mock SMTP, not Ethereal fallback

### Analytics Endpoints (Phase 7)
- All analytics endpoints require API key auth (`X-API-Key` header)
- Webhook endpoint (`POST /webhooks/email-status`) is PUBLIC — no auth required
- Date range filtering: `?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`
- Hourly endpoint requires `?date=YYYY-MM-DD` parameter
- Activity endpoint: `?limit=N` (max 100)
- Webhook updates are immediately reflected in analytics queries

### Route Ordering Pitfall
- **Critical**: Analytics routes (including webhook) must be registered BEFORE email routes in `src/routes/index.js`
- Email routes apply `router.use(authenticateApiKey)` which catches ALL sub-routes
- If analytics routes are after email routes, the webhook endpoint gets caught by email router's auth middleware and returns 401
- This is a common issue when adding new route groups — always check middleware ordering

## Common Issues

- **401 on public endpoints**: Check route registration order in `src/routes/index.js`. Middleware from one router can catch routes meant for another.
- **SMTP connection refused**: Ensure mock SMTP is running on port 2525 before starting the app server
- **Domain limit reached on trial**: Deactivate existing domains first, or force-verify via DB
- **API key not working**: Ensure domain is both verified AND active. Check key hasn't expired.
- **Empty analytics**: Send some test emails first to populate `email_logs` table

## DB Quick Reference

```bash
# Connect
PGPASSWORD=email_api_pass psql -U email_api_user -d email_api_saas -h localhost

# Useful queries
SELECT id, email, is_verified FROM users;
SELECT id, domain_name, is_verified, is_active FROM domains;
SELECT key_prefix, status, domain_id FROM api_keys;
SELECT id, status, message_id, subject FROM email_logs;
SELECT status, COUNT(*) FROM email_logs GROUP BY status;
```
# Testing Email API SaaS

## Environment Setup

### Services Required
- PostgreSQL (start with `sudo service postgresql start`)
- Redis (start with `sudo service redis-server start`)
- Mock SMTP server on port 2525 (see `/tmp/mock-smtp.js` pattern)
- App server on port 3000

### Known Issues
- `config/index.js` defines `jwt.accessSecret`/`jwt.refreshSecret` but `utils/jwt.js` references `config.jwt.secret`. This might be fixed in a future PR. Workaround: use a Node.js preload script to patch the config:
  ```bash
  node -r /tmp/patch-jwt.js src/server.js
  ```
  Where `patch-jwt.js` adds `config.jwt.secret = config.jwt.accessSecret`.

### Database Access
```bash
PGPASSWORD=email_api_pass psql -U email_api_user -h localhost -d email_api_saas
```

## API Field Names (Common Gotchas)
- Domain creation: `{"domainName": "example.com"}` (NOT `domain`)
- API key creation: `{"keyName": "My Key", "domainId": "uuid"}` (NOT `name`)
- API key response: `data.rawKey` for the full key (NOT `data.apiKey.full_key` or `data.apiKey.rawKey`)
- API key auth header: `X-API-Key: ea_...`
- Email status in response: `data.emailLog.status` (NOT `data.status`)

## Test Data Setup Flow
1. Register user: `POST /api/v1/auth/register` with `{name, email, password}`
2. Verify email in DB: `UPDATE users SET email_verified=true WHERE id='...'`
3. Login: `POST /api/v1/auth/login` → `data.accessToken`
4. Add domain: `POST /api/v1/domains` with `{domainName}` + Bearer token
5. Verify domain in DB: `UPDATE domains SET is_verified=true WHERE id='...'`
6. Create API key: `POST /api/v1/api-keys` with `{keyName, domainId}` + Bearer token
7. Use API key: `X-API-Key` header on email endpoints

## Plan Limits (Seed Data)
| Plan | Rate/sec | Daily | Monthly | Domains | API Keys |
|------|----------|-------|---------|---------|----------|
| trial | 1 | 100 | 1,000 | 1 | 1 |
| basic | 5 | 5,000 | 50,000 | 5 | 5 |
| pro | 20 | 50,000 | 500,000 | 20 | 20 |

## Rate Limiting Testing
- Redis key format: `rate_limit:{apiKeyId}:{unix_second}`
- Flush rate limit keys: `redis-cli KEYS "rate_limit:*" | xargs -r redis-cli DEL`
- Always `sleep 1.5` between tests to ensure clean rate limit windows
- To test plan upgrade: `UPDATE user_plans SET plan_id = (SELECT id FROM plans WHERE name='basic') WHERE user_id='...'`
- Rate limit takes effect immediately (no caching) since it reads fresh from DB on each request

## Devin Secrets Needed
No external secrets required — all testing uses local services (PostgreSQL, Redis, mock SMTP).
