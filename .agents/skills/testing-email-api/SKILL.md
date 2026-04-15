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
