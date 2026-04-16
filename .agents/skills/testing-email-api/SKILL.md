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
