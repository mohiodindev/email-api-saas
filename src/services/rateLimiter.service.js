/**
 * Rate Limiter Service
 * Redis token-bucket algorithm for atomic rate limiting.
 *
 * Public API:
 *   acquireToken(userId, ratePerSecond)        Per-user per-second bucket used
 *                                              by email.worker.js for plan-level
 *                                              throttling (delays instead of rejecting).
 *   acquireMailboxToken(mailboxId, perMinute)  Per-mailbox per-minute bucket.
 *                                              Keyed as `rate:mailbox:{mailboxId}`.
 *                                              Used by email.worker.js + the
 *                                              mailbox-send HTTP middleware to
 *                                              reject (429) excess traffic.
 *
 * Both functions delegate to the same atomic Lua script so bucket semantics
 * are identical — only the bucket size / refill rate / key / TTL differ.
 */

const { getSharedRedis } = require('../config/redisClient');
const logger = require('../utils/logger');

/**
 * Atomic token-bucket Lua script.
 *
 * KEYS[1] = redis key (e.g. rate:user:<id> or rate:mailbox:<id>)
 * ARGV[1] = maxTokens      (bucket size)
 * ARGV[2] = refillPerSec   (tokens added per second)
 * ARGV[3] = now            (current time in ms)
 * ARGV[4] = ttlSeconds     (expiry on the bucket hash)
 *
 * Returns:
 *    1             token acquired — allowed
 *   -<waitMs>      bucket empty — wait <waitMs> ms until next token
 */
const TOKEN_BUCKET_SCRIPT = `
local key          = KEYS[1]
local maxTokens    = tonumber(ARGV[1])
local refillPerSec = tonumber(ARGV[2])
local now          = tonumber(ARGV[3])
local ttlSeconds   = tonumber(ARGV[4])

local data       = redis.call('HMGET', key, 'tokens', 'lastRefill')
local tokens     = tonumber(data[1])
local lastRefill = tonumber(data[2])

if tokens == nil then
  tokens     = maxTokens
  lastRefill = now
end

local elapsed   = (now - lastRefill) / 1000.0
local newTokens = elapsed * refillPerSec
tokens      = math.min(maxTokens, tokens + newTokens)
lastRefill  = now

if tokens >= 1 then
  tokens = tokens - 1
  redis.call('HMSET', key, 'tokens', tostring(tokens), 'lastRefill', tostring(lastRefill))
  redis.call('EXPIRE', key, ttlSeconds)
  return 1
else
  local deficit = 1 - tokens
  local waitMs  = math.ceil((deficit / refillPerSec) * 1000)
  redis.call('HMSET', key, 'tokens', tostring(tokens), 'lastRefill', tostring(lastRefill))
  redis.call('EXPIRE', key, ttlSeconds)
  return -waitMs
end
`;

/**
 * Core bucket call. Fails open on Redis error.
 *
 * @param {string} key
 * @param {number} maxTokens
 * @param {number} refillPerSec
 * @param {number} ttlSeconds
 * @returns {Promise<{allowed: boolean, retryAfterMs: number|null}>}
 */
const acquireBucket = async (key, maxTokens, refillPerSec, ttlSeconds) => {
  if (!maxTokens || maxTokens <= 0) {
    return { allowed: true, retryAfterMs: null };
  }

  const client = getSharedRedis();
  const now = Date.now();

  try {
    const result = await client.eval(
      TOKEN_BUCKET_SCRIPT,
      1,
      key,
      maxTokens,
      refillPerSec,
      now,
      ttlSeconds,
    );

    if (result === 1) {
      return { allowed: true, retryAfterMs: null };
    }
    return { allowed: false, retryAfterMs: Math.abs(result) };
  } catch (err) {
    // Fail-open: a Redis outage must not block sends across the fleet.
    logger.error('Rate limiter Redis error — failing open', {
      key,
      error: err.message,
    });
    return { allowed: true, retryAfterMs: null };
  }
};

/**
 * Per-user per-second token bucket.
 * Used by the worker to DELAY jobs when a user exceeds their plan rate.
 */
const acquireToken = async (userId, ratePerSecond) => {
  if (!ratePerSecond || ratePerSecond <= 0) {
    return { allowed: true, retryAfterMs: null };
  }
  const result = await acquireBucket(
    `rate:user:${userId}`,
    ratePerSecond,
    ratePerSecond,
    60,
  );
  if (!result.allowed) {
    logger.debug('User rate limit applied', {
      userId,
      ratePerSecond,
      retryAfterMs: result.retryAfterMs,
    });
  }
  return result;
};

/**
 * Per-mailbox per-minute token bucket.
 *
 * Key:    rate:mailbox:{mailboxId}
 * Size:   perMinute tokens
 * Refill: perMinute / 60 tokens per second
 * TTL:    120s (always > the 60s refill window so active buckets never expire
 *               mid-window; idle buckets reset cleanly).
 *
 * Unlike acquireToken, callers are expected to REJECT on {allowed:false}
 * (HTTP 429 / email_log status=failed), not delay.
 */
const acquireMailboxToken = async (mailboxId, perMinute) => {
  if (!mailboxId) {
    return { allowed: true, retryAfterMs: null };
  }
  const limit = perMinute && perMinute > 0 ? perMinute : 0;
  if (!limit) {
    return { allowed: true, retryAfterMs: null };
  }

  const result = await acquireBucket(
    `rate:mailbox:${mailboxId}`,
    limit,
    limit / 60,
    120,
  );

  if (!result.allowed) {
    logger.warn('Mailbox rate limit exceeded', {
      mailboxId,
      perMinute: limit,
      retryAfterMs: result.retryAfterMs,
    });
  }
  return result;
};

/**
 * Close is a no-op — Redis lifecycle is managed by the shared client.
 */
const close = async () => {};

module.exports = {
  acquireToken,
  acquireMailboxToken,
  close,
};
