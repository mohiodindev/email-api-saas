# CRITICAL RISK REPORT — Email API SaaS Platform

**Audit Date:** 2026-04-16
**Auditor:** Production Backend Engineering Review
**Scope:** Full system audit of email sending pipeline, infrastructure, and security

---

## System Architecture Overview

### Email Send Flow
```
Client → POST /api/v1/send-email (API Key Auth)
  → emailValidator.validateSendEmail()
  → emailController.sendEmail()
    → emailService.sendEmail()
      → userPlanRepository.getUserPlan() — fetch plan limits
      → emailLogRepository.getDailyCount() — SELECT COUNT(*) [RISK]
      → emailLogRepository.getMonthlyCount() — SELECT COUNT(*) [RISK]
      → emailLogRepository.create() — INSERT email_logs (status=queued)
      → emailQueue.addEmailJob() — BullMQ add to Redis queue
        → Worker picks up job
          → suppressionRepository.findSuppressed() — check blocklist
          → nodemailer.sendMail() — SMTP send [NO DKIM, NO TIMEOUT]
          → emailLogRepository.updateStatus() — mark sent/failed
```

### Queue Processing Flow
```
BullMQ Queue: "emailQueue"
  → Redis-backed (ioredis)
  → Worker concurrency: 5 (hardcoded)
  → Retry: 3 attempts, exponential backoff (2s, 4s, 8s)
  → No rate limiter configured on queue
  → No per-user throughput control
```

### Worker Lifecycle
```
server.js starts → createEmailWorker() called IN SAME PROCESS
  → Worker shares event loop with Express API server
  → Worker crash = API server crash (no isolation)
  → Graceful shutdown: worker.close() on SIGTERM/SIGINT
```

### Failure Handling Flow
```
Job fails → BullMQ retries (up to 3 attempts)
  → After all retries exhausted → email_logs.status = 'failed'
  → Worker error event → logged only (no recovery)
  → No dead letter queue
  → No alert mechanism
```

---

## 1. Rate Limiting Audit

### Current State
| Location | Type | Configuration |
|----------|------|---------------|
| `src/app.js:22-35` | Global HTTP | 100 req/15 min (express-rate-limit) |
| `src/services/emailService.js:25-42` | Plan-based daily/monthly | SQL COUNT(*) check |
| `src/workers/email.worker.js:130` | Worker concurrency | Fixed at 5 |
| `src/queues/emailQueue.js:12-27` | BullMQ queue | **No limiter configured** |

### Missing Enforcement Points
1. **No per-second rate limiting** — Plans define `rate_limit_per_second` but it is never enforced
2. **No per-user queue throttling** — All users share the same unthrottled queue
3. **No worker-level rate control** — Worker processes jobs as fast as possible
4. **No burst protection** — A single user can flood the queue with thousands of jobs instantly
5. **SMTP server has no send-rate protection** — Worker will fire SMTP requests at max concurrency

### Risk: Burst Overload
A single API call loop can queue unlimited emails (limited only by the SQL COUNT check which has a race window). With concurrency=5 and no rate limiter, the worker will slam the SMTP server with 5 parallel sends continuously.

---

## 2. Quota Enforcement Audit

### Unsafe SQL COUNT Locations

| File | Line | Query | Risk |
|------|------|-------|------|
| `emailLogRepository.js` | 112-118 | `SELECT COUNT(*) FROM email_logs WHERE user_id=$1 AND created_at >= CURRENT_DATE` | **CRITICAL: Race condition + O(n) scan** |
| `emailLogRepository.js` | 121-128 | `SELECT COUNT(*) FROM email_logs WHERE user_id=$1 AND created_at >= date_trunc('month', CURRENT_DATE)` | **CRITICAL: Race condition + O(n) scan** |
| `emailLogRepository.js` | 87-90 | `SELECT COUNT(*) as total FROM email_logs el WHERE ...` | Pagination (acceptable) |
| `domainRepository.js` | 57 | `SELECT COUNT(*) FROM domains WHERE user_id=$1 AND is_active=true` | Low volume (acceptable) |
| `apiKeyRepository.js` | 47 | `SELECT COUNT(*) FROM api_keys WHERE user_id=$1 AND status='active'` | Low volume (acceptable) |

### Race Condition Exposure
```
Request A: getDailyCount() → returns 99 (limit=100)
Request B: getDailyCount() → returns 99 (limit=100)
Request A: emailLogRepository.create() → count now 100
Request B: emailLogRepository.create() → count now 101 ← QUOTA VIOLATED
```

### Performance Risk
With 100K+ rows in `email_logs`, the COUNT(*) query will degrade. The composite index on `(user_id, created_at)` helps but COUNT(*) still requires a full index scan of matching rows.

---

## 3. DKIM Signing Audit

### Status: NON-FUNCTIONAL

| Component | Status | Location |
|-----------|--------|----------|
| Key generation | WORKING | `src/utils/dns.js:28-60` — RSA 2048-bit keypair generated |
| Private key storage | STORED | `domains.dkim_private_key` column in PostgreSQL |
| DKIM selector | STORED | `domains.dkim_selector` column |
| DNS record generation | WORKING | Public key formatted as DKIM TXT record |
| **Email signing** | **NOT IMPLEMENTED** | `email.worker.js` — nodemailer `dkim` option never set |

DKIM keys are generated and stored in the database when a domain is added, but they are never loaded or passed to Nodemailer's `dkim` option during email sending. Every email sent by this system lacks a DKIM signature.

---

## 4. Worker Stability Audit

### Worker Failure Scenarios

| Scenario | Impact | Mitigation |
|----------|--------|------------|
| SMTP connection hangs indefinitely | Worker thread blocked, no timeout configured | **NONE** — no connectionTimeout/socketTimeout |
| Worker crashes (unhandled error) | API server also crashes (same process) | **NONE** — no process isolation |
| Redis connection lost | Worker stops processing, no reconnect logic | **PARTIAL** — BullMQ has built-in reconnect |
| SMTP server overloaded | 5 parallel connections fire continuously | **NONE** — no rate limiting |
| Database connection pool exhausted | Suppression check + status update fail | **PARTIAL** — pool max=10, worker concurrency=5 |
| Memory leak in long-running worker | Gradual memory growth, eventual OOM | **NONE** — no monitoring |

### Configuration Issues
- **Concurrency hardcoded:** `concurrency: 5` at `email.worker.js:130`
- **No SMTP timeouts:** Nodemailer transport created without `connectionTimeout` or `socketTimeout`
- **No connection pooling config:** Default nodemailer behavior (single connection reuse)
- **Worker runs in API process:** `server.js:21` — `emailWorker = createEmailWorker()`

---

## 5. Database Performance Audit

### Index Status

| Table.Column | Index Exists | Used By |
|--------------|-------------|---------|
| `email_logs.message_id` | **NO** | Webhook status updates (`WHERE message_id = $1`) |
| `email_logs.user_id` | YES | Quota checks, listing, analytics |
| `email_logs.created_at` | YES | Daily/monthly counts, date filtering |
| `email_logs.(user_id, created_at)` | YES (composite) | Daily/monthly count queries |
| `email_logs.(user_id, status)` | YES (composite) | Status-filtered queries |
| `domains.user_id` | YES | Domain listing, count queries |

### Missing Index
- **`email_logs.message_id`** — Used by `analyticsRepository.updateEmailStatus()` for webhook processing. Without an index, this is a full table scan on every webhook call. At scale this becomes a critical bottleneck.

---

## 6. Webhook Security Audit

### Current State
```
POST /api/v1/webhooks/email-status → validateWebhook → analyticsController.processWebhook
```

- **Authentication:** NONE
- **Signature verification:** NONE
- **Rate limiting:** Global only (100 req/15 min shared with all routes)
- **User validation:** NONE — updates by `message_id` only, no user_id check
- **Impact:** Any external party can update any email's status by guessing/enumerating message IDs

---

## 7. Production Safety

### Startup Validation
| Check | Status |
|-------|--------|
| JWT_SECRET not default | **MISSING** — Falls back to `'change-me-in-production'` |
| JWT_SECRET minimum length | **MISSING** |
| SMTP config present | **MISSING** — Falls back to Ethereal test account |
| Redis connectivity | **MISSING** — No pre-flight check |
| Database connectivity | **PRESENT** — `testConnection()` called on startup |

---

## Risk Summary Table

| # | Risk | Severity | Impact | File(s) |
|---|------|----------|--------|---------|
| 1 | No per-second rate limiting | CRITICAL | SMTP overload, provider blacklisting | `email.worker.js`, `emailQueue.js` |
| 2 | SQL COUNT quota race condition | CRITICAL | Quota bypass under concurrency | `emailService.js`, `emailLogRepository.js` |
| 3 | DKIM signing not implemented | HIGH | Emails fail SPF/DKIM alignment, deliverability impact | `email.worker.js` |
| 4 | Worker runs in API process | HIGH | Worker crash = full service outage | `server.js` |
| 5 | No SMTP timeouts | HIGH | Worker deadlock on hung SMTP | `email.worker.js` |
| 6 | Webhook unauthenticated | HIGH | Status spoofing, data integrity risk | `analytics.js` route |
| 7 | Missing `message_id` index | MEDIUM | Webhook query full table scan | Migration schema |
| 8 | JWT secret has unsafe default | HIGH | Token forgery in misconfigured deploys | `config/index.js` |
| 9 | No production startup validation | MEDIUM | Silent misconfiguration in production | `server.js` |
| 10 | No BullMQ rate limiter | HIGH | Uncontrolled SMTP throughput | `emailQueue.js` |
