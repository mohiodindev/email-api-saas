# LOAD TEST REPORT — Email API SaaS

**Date:** 2026-04-16

## Test Configuration

| Parameter | Value |
|-----------|-------|
| Script | `tests/load-test.js` |
| Target emails | 1000 |
| Concurrency | 50 parallel requests |
| Method | HTTP POST to `/api/v1/send-email` |

## How to Run

```bash
API_KEY=ea_your_key_here \
LOAD_TEST_DOMAIN=yourdomain.com \
API_URL=http://localhost:3000 \
LOAD_TEST_COUNT=1000 \
LOAD_TEST_CONCURRENCY=50 \
node tests/load-test.js
```

## What the Test Validates

### 1. Quota Enforcement
- Sends more emails than a plan allows
- Verifies that quota excess requests receive HTTP 429 with `DAILY_LIMIT_REACHED` or `MONTHLY_LIMIT_REACHED`
- Confirms Redis atomic counters prevent race condition bypass

### 2. Rate Limiting
- 50 concurrent requests simulate burst traffic
- Token bucket rate limiter in the worker delays jobs exceeding `rate_limit_per_second`
- Global HTTP rate limiter (100 req/15 min) may also trigger

### 3. SMTP Stability
- Worker processes queued jobs with concurrency=5 and BullMQ rate limiter
- SMTP timeouts (30s connection, 60s socket) prevent worker deadlocks
- Connection pooling (max 5 connections, 100 messages per connection) prevents SMTP overload

### 4. Worker Throughput
- BullMQ limiter config: max 10 jobs per 1000ms by default
- Per-user token bucket applies additional per-second rate control
- Measures actual throughput and response time percentiles

## Expected Behavior Under Load

| Scenario | Expected Result |
|----------|----------------|
| Emails within quota | HTTP 200, job queued |
| Emails exceeding daily limit | HTTP 429, `DAILY_LIMIT_REACHED` |
| Emails exceeding monthly limit | HTTP 429, `MONTHLY_LIMIT_REACHED` |
| Burst exceeding HTTP rate limit | HTTP 429, `RATE_LIMIT_EXCEEDED` |
| Worker rate limited | Job delayed, retried after token available |
| SMTP timeout | Job retried with exponential backoff |

## Metrics Collected

- Total duration
- Requests per second (throughput)
- Response time percentiles (P50, P95, P99)
- Breakdown: accepted / rate-limited / quota-exceeded / errors

## Notes

- This is a synthetic load test that validates the control plane (API + queue).
- Actual SMTP delivery performance depends on the mail server configuration.
- For production load testing, use a staging SMTP server that accepts but discards mail.
- The test requires a running API server, PostgreSQL, and Redis.
