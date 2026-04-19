# Testing Email API SaaS Backend

## Prerequisites
- PostgreSQL running on localhost:5432
- Redis running on localhost:6379
- Node.js installed with `npm install` completed

## Local Dev Setup

```bash
# Start services
sudo systemctl start postgresql redis-server

# Start the server
node src/server.js
# Or with auto-reload:
npm run dev
```

Server runs on `http://localhost:3000`. Health check: `GET /api/v1/health`.

## Authentication for Testing

1. Register a test user:
```bash
curl -s -X POST http://localhost:3000/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"Test1234!","name":"Test User"}'
```

2. Verify email directly in DB (shortcut for testing):
```bash
PGPASSWORD=email_api_pass psql -U email_api_user -h localhost -d email_api_saas \
  -c "UPDATE users SET email_verified=true, email_verification_token=NULL WHERE email='test@example.com';"
```

3. Login to get JWT:
```bash
curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"Test1234!"}'
```
Extract `data.accessToken` from response.

4. Use JWT in subsequent requests:
```bash
curl -H "Authorization: Bearer $ACCESS_TOKEN" http://localhost:3000/api/v1/...
```

## Key API Endpoints

| Area | Method | Path | Auth |
|------|--------|------|------|
| Auth | POST | /api/v1/auth/register | Public |
| Auth | POST | /api/v1/auth/login | Public |
| Contacts | POST/GET | /api/v1/contacts | JWT |
| Contact Lists | POST/GET | /api/v1/contacts/lists | JWT |
| Contact List | GET/PATCH/DELETE | /api/v1/contacts/lists/:listId | JWT |
| List Members | POST/GET/DELETE | /api/v1/contacts/lists/:listId/members | JWT |
| CSV Import | POST | /api/v1/contacts/import | JWT |
| Dovecot Auth | POST | /internal/dovecot/auth | Internal |
| WebSocket | WS | /ws/logs?token=<jwt> | JWT query param |
| Health | GET | /api/v1/health | Public |

## WebSocket Testing

Use the `ws` package (already installed):
```javascript
const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:3000/ws/logs?token=<jwt>');
ws.on('open', () => console.log('Connected'));
ws.on('close', (code, reason) => console.log('Closed:', code, reason.toString()));
ws.on('message', (data) => console.log('Event:', data.toString()));
```

Invalid tokens get close code `4001` with reason "Unauthorized".

## Database Access

```bash
PGPASSWORD=email_api_pass psql -U email_api_user -h localhost -d email_api_saas
```

## Known Issues

- **Migration 012 enum bug**: `provider_type` default value has extra quotes (`'smtp'` instead of `smtp`). This blocks migrations 011-015 from running via `npm run migrate:up`. The contacts tables (migration 016) can be created manually but the mailboxes table may not exist, causing Dovecot auth bridge to return 500 instead of 403 for invalid credentials.
- **Migration workaround**: Run individual migration SQL directly against the DB if the migration runner is blocked.
- **Pre-existing lint errors**: 7 lint errors exist in files from earlier phases (mailboxRepository, authService, inboundEmail.service, mailboxService, storage.service, webhookService). These are not related to new features.

## Devin Secrets Needed

No secrets required for local testing — all credentials are in `.env` with dev defaults.
