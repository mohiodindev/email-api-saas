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
