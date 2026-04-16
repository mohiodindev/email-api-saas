# Testing email-api-saas

## Prerequisites

- PostgreSQL must be running (`sudo systemctl status postgresql`)
- Database must exist with the user/password from `.env`
- Migrations must be applied: `npm run migrate up`

## Devin Secrets Needed

No external secrets required. Database credentials are in `.env` (local dev only). Source them with `source .env` or read them from the file.

## Starting the Server

```bash
cd /home/ubuntu/repos/email-api-saas
node src/server.js &
```

Expect to see:
- `Server started` log with port 3000
- `Database connected successfully` log

Verify: `curl http://localhost:3000/api/v1/health`

## Database Management

### Clean test data between runs
Use the DB credentials from `.env` to connect:
```bash
PGPASSWORD=$DB_PASSWORD psql -U $DB_USER -d $DB_NAME -h localhost -c "DELETE FROM user_plans; DELETE FROM email_logs; DELETE FROM api_keys; DELETE FROM domains; DELETE FROM users;"
```

Note: Delete in dependency order (user_plans before users) to avoid FK violations.

### Check tables exist
```bash
PGPASSWORD=$DB_PASSWORD psql -U $DB_USER -d $DB_NAME -h localhost -c "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name;"
```

Expected: 7 tables (api_keys, domains, email_logs, pgmigrations, plans, user_plans, users)

## Auth Endpoints (Phase 3)

Base URL: `http://localhost:3000/api/v1/auth`

### Full Auth Flow Test Sequence

1. **Register**: `POST /register` with `{name, email, password}` -> 201, returns `verificationToken`
2. **Verify email**: `GET /verify/{token}` -> 200, `email_verified: true`
3. **Login**: `POST /login` with `{email, password}` -> 200, returns `accessToken` + `refreshToken`
4. **Profile**: `GET /profile` with `Authorization: Bearer {accessToken}` -> 200, includes plan details
5. **Forgot password**: `POST /forgot-password` with `{email}` -> 200, returns `resetToken` (dev mode)
6. **Reset password**: `POST /reset-password` with `{token, password}` -> 200
7. **Refresh token**: `POST /refresh-token` with `{refreshToken}` -> 200, new token pair

### Password Requirements
- 8-128 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number

### Error Codes to Verify
- `EMAIL_ALREADY_EXISTS` (409) - duplicate registration
- `VALIDATION_ERROR` (400) - bad input
- `INVALID_CREDENTIALS` (401) - wrong password
- `AUTH_REQUIRED` (401) - missing Bearer token
- `INVALID_VERIFICATION_TOKEN` (400) - bad/expired verify token
- `INVALID_RESET_TOKEN` (400) - bad/expired reset token

## Testing Notes

- All testing is shell-based (curl). No browser/GUI recording needed.
- The `verificationToken` is returned in the register response (dev mode only) since SMTP is not yet implemented.
- The `resetToken` is returned in forgot-password response only when `NODE_ENV !== 'production'`.
- The server might need to be started in background with `&` - check it didn't crash silently by curling health endpoint.
- Express error handler includes stack traces in dev mode; these won't appear in production.
- Trial plan is auto-assigned on registration: 100 emails/day, 1000 emails/month.
# Email API SaaS — Testing Skill

## Environment Setup

1. **PostgreSQL** must be running on localhost:5432
   - DB: `email_api_saas`, User: `email_api_user`, Password: `email_api_pass`
2. **Start server**: `node src/server.js` from repo root (port 3000)
3. **Health check**: `curl http://localhost:3000/api/v1/health`

## Devin Secrets Needed

None — all credentials are local development defaults in `.env`.

## Pre-Test Data Cleanup

Before running tests, clean stale data to avoid conflicts:

```bash
PGPASSWORD=email_api_pass psql -U email_api_user -d email_api_saas -h localhost -c \
  "DELETE FROM domains; DELETE FROM api_keys; DELETE FROM email_logs; DELETE FROM user_plans; DELETE FROM users;"
```

Order matters due to foreign key constraints — delete child tables first.

## Auth Flow (Required Before Domain/API Key Tests)

```bash
# Register
curl -s -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"Password1"}'

# Login to get Bearer token
LOGIN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Password1"}')
TOKEN=$(echo "$LOGIN" | node -p "JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')).data.accessToken")
```

All protected endpoints need: `-H "Authorization: Bearer $TOKEN"`

## Domain Testing Patterns

- **Add domain**: `POST /api/v1/domains` with `{"domainName": "example.com"}`
- **List domains**: `GET /api/v1/domains`
- **Get domain**: `GET /api/v1/domains/:id`
- **Verify domain**: `POST /api/v1/domains/:id/verify` (will fail without real DNS TXT record)
- **Check DNS**: `POST /api/v1/domains/:id/check-dns`
- **Delete domain**: `DELETE /api/v1/domains/:id` (soft delete, sets is_active=false)

## Known Behaviors

- **Domain limit vs duplicate check**: The service checks plan limits *before* checking for duplicates. On a trial plan (limit=1), adding a second domain (even a duplicate) returns `DOMAIN_LIMIT_REACHED` (403), not `DOMAIN_ALREADY_EXISTS` (409). This is expected.
- **DNS verification**: `testdomain.com` resolves in DNS but won't have our verification TXT record, so verify returns `VERIFICATION_FAILED` (400). For `check-dns`, SPF may show "invalid" (domain has its own SPF), while DKIM/DMARC show "not_found".
- **Blocked domains**: gmail.com, yahoo.com, hotmail.com, outlook.com, aol.com, icloud.com, mail.com, protonmail.com are blocked at the validator level with `BLOCKED_DOMAIN` (400).
- **Server restart**: After pushing new code, the running server must be restarted (`pkill -f 'node src/server.js'` then restart) to pick up changes.

## Plan Limits (Seed Data)

| Plan | Daily | Monthly | Domains | API Keys |
|------|-------|---------|---------|----------|
| Trial | 100 | 1,000 | 1 | 1 |
| Basic | 5,000 | 50,000 | 5 | 5 |
| Pro | 50,000 | 500,000 | 20 | 20 |

## Tips

- Use `curl -s -w "\nHTTP:%{http_code}"` to see both response body and status code
- Extract values from JSON responses with: `echo "$RESP" | node -p "JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')).data.field"`
- All tests are shell-only (curl) — no browser recording needed
- Error responses include `success: false` and `error.code` for programmatic checking
