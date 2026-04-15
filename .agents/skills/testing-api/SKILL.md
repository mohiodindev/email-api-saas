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
