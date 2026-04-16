# Testing the Email API SaaS Backend

## Running the Dev Server

```bash
cp .env.example .env  # Only needed first time
npm run dev           # Uses nodemon, auto-reloads on changes
# OR
node src/server.js    # Direct start without auto-reload
```

Server runs on `http://localhost:3000` by default (configurable via PORT in .env).

## Available Endpoints (Phase 1)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Service info (name, version) |
| GET | `/api/v1/health` | Health check (status, uptime, timestamp) |
| * | Any undefined route | Returns structured 404 JSON error |

## Testing Approach

- **Endpoints:** Hit each endpoint via browser or curl, verify JSON structure
- **Success response format:** `{ success: true, data: {...} }`
- **Error response format:** `{ success: false, error: { code, message } }`
- **Security headers:** Verify helmet headers via `curl -sI http://localhost:3000/` — expect `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, no `X-Powered-By`
- **Rate limiting:** Global rate limit is 100 requests per 15-minute window

## Linting

```bash
npx eslint src/       # ESLint v9 flat config
```
