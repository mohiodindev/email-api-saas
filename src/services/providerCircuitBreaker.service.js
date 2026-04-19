/**
 * Provider Circuit Breaker
 *
 * Rules:
 *   • If a provider fails ≥ THRESHOLD times inside WINDOW_SECONDS,
 *     trip the breaker (state = OPEN).
 *   • While OPEN, the provider is skipped by the routing service.
 *   • After COOLDOWN_SECONDS the key expires, implicitly moving the breaker
 *     back to CLOSED — the next send attempt acts as a probe. If the probe
 *     succeeds → stays CLOSED. If it fails → immediately tripped again.
 *
 * Redis layout (all keys are per-provider):
 *   cb:provider:{id}:failures   ZSET     score=timestamp, member=timestamp
 *                                         Sliding window of failure events
 *                                         used by the tripping logic.
 *   cb:provider:{id}:open       STRING   Presence = breaker is OPEN.
 *                                         Value = openedAt ms. TTL = cooldown.
 *
 * Tuning via env:
 *   PROVIDER_CB_FAILURE_THRESHOLD  default 5
 *   PROVIDER_CB_WINDOW_SECONDS     default 60
 *   PROVIDER_CB_COOLDOWN_SECONDS   default 60
 */

const { getSharedRedis } = require('../config/redisClient');
const logger = require('../utils/logger');

const FAILURE_THRESHOLD =
  parseInt(process.env.PROVIDER_CB_FAILURE_THRESHOLD, 10) || 5;
const WINDOW_SECONDS =
  parseInt(process.env.PROVIDER_CB_WINDOW_SECONDS, 10) || 60;
const COOLDOWN_SECONDS =
  parseInt(process.env.PROVIDER_CB_COOLDOWN_SECONDS, 10) || 60;

const failKey = (id) => `cb:provider:${id}:failures`;
const openKey = (id) => `cb:provider:${id}:open`;

/**
 * Atomic failure-record + trip check.
 *
 * KEYS[1] = failures sorted-set key
 * KEYS[2] = open-state key
 * ARGV[1] = now (ms)
 * ARGV[2] = windowMs
 * ARGV[3] = threshold
 * ARGV[4] = cooldownSec
 *
 * Returns: { tripped:int, count:int }
 *   tripped=1 → this failure crossed the threshold; breaker is now OPEN.
 *   tripped=0 → under threshold; breaker remains CLOSED.
 *
 * Implementation notes:
 *   • If the breaker is already OPEN we don't re-trip; the existing TTL
 *     continues to control recovery. The failure is still recorded so ops
 *     can see traffic hitting a disabled provider.
 *   • When the breaker trips we DELete the failure set — fresh start after
 *     cooldown. The new window only counts post-recovery failures.
 */
const RECORD_FAILURE_SCRIPT = `
local failKey     = KEYS[1]
local openKey     = KEYS[2]
local now         = tonumber(ARGV[1])
local windowMs    = tonumber(ARGV[2])
local threshold   = tonumber(ARGV[3])
local cooldownSec = tonumber(ARGV[4])

redis.call('ZADD', failKey, now, now)
redis.call('ZREMRANGEBYSCORE', failKey, '-inf', now - windowMs)
redis.call('EXPIRE', failKey, math.ceil(windowMs / 1000) + 10)

local count = redis.call('ZCARD', failKey)

-- Already open? Don't re-trip; just keep counting for observability.
if redis.call('EXISTS', openKey) == 1 then
  return {0, count}
end

if count >= threshold then
  redis.call('SET', openKey, tostring(now), 'EX', cooldownSec)
  redis.call('DEL', failKey)
  return {1, count}
end

return {0, count}
`;

/**
 * Record a provider-level failure.
 * Returns { tripped, failureCount, cooldownSec? } where tripped=true only on
 * the transition from CLOSED → OPEN.
 */
const recordFailure = async (providerId) => {
  if (!providerId) {return { tripped: false, failureCount: 0 };}

  const client = getSharedRedis();
  const now = Date.now();

  try {
    const result = await client.eval(
      RECORD_FAILURE_SCRIPT,
      2,
      failKey(providerId),
      openKey(providerId),
      now,
      WINDOW_SECONDS * 1000,
      FAILURE_THRESHOLD,
      COOLDOWN_SECONDS,
    );

    const [trippedFlag, count] = Array.isArray(result) ? result : [0, 0];
    const tripped = trippedFlag === 1;

    if (tripped) {
      logger.warn('Provider circuit breaker TRIPPED', {
        providerId,
        failureCount: count,
        windowSeconds: WINDOW_SECONDS,
        cooldownSeconds: COOLDOWN_SECONDS,
      });
    } else {
      logger.debug('Provider failure recorded', {
        providerId,
        failureCount: count,
        threshold: FAILURE_THRESHOLD,
      });
    }

    return {
      tripped,
      failureCount: Number(count),
      ...(tripped ? { cooldownSec: COOLDOWN_SECONDS } : {}),
    };
  } catch (err) {
    // Fail-open — a broken circuit breaker must never take the fleet down.
    logger.error('Circuit breaker Redis error (recordFailure) — failing open', {
      providerId,
      error: err.message,
    });
    return { tripped: false, failureCount: 0 };
  }
};

/**
 * Record a successful send. Clears the sliding failure window *and* any
 * OPEN flag (so a probe-call that succeeds returns us to CLOSED immediately).
 */
const recordSuccess = async (providerId) => {
  if (!providerId) {return;}
  const client = getSharedRedis();
  try {
    await client.del(failKey(providerId), openKey(providerId));
  } catch (err) {
    logger.debug('Circuit breaker clear on success failed (non-fatal)', {
      providerId,
      error: err.message,
    });
  }
};

/**
 * Fast check: is the breaker currently OPEN?
 * Returns { open, openedAt?, secondsRemaining? }.
 */
const getState = async (providerId) => {
  if (!providerId) {return { open: false };}
  const client = getSharedRedis();

  try {
    const [raw, ttl] = await Promise.all([
      client.get(openKey(providerId)),
      client.ttl(openKey(providerId)),
    ]);

    if (!raw) {
      const count = await client.zcard(failKey(providerId));
      return {
        open: false,
        failureCount: Number(count) || 0,
        threshold: FAILURE_THRESHOLD,
        windowSeconds: WINDOW_SECONDS,
      };
    }

    return {
      open: true,
      openedAt: new Date(parseInt(raw, 10)).toISOString(),
      secondsRemaining: ttl > 0 ? ttl : 0,
      threshold: FAILURE_THRESHOLD,
      windowSeconds: WINDOW_SECONDS,
      cooldownSeconds: COOLDOWN_SECONDS,
    };
  } catch (err) {
    logger.debug('Circuit breaker state read failed (non-fatal)', {
      providerId,
      error: err.message,
    });
    return { open: false };
  }
};

/**
 * Returns true if the breaker for this provider is OPEN.
 * Optimised for the hot path in provider routing — single MGET across all
 * providers via getOpenMap(providerIds) is preferred when checking more
 * than one provider.
 */
const isOpen = async (providerId) => {
  if (!providerId) {return false;}
  try {
    const client = getSharedRedis();
    const raw = await client.get(openKey(providerId));
    return !!raw;
  } catch (err) {
    logger.debug('isOpen read failed (non-fatal) — failing open', {
      providerId,
      error: err.message,
    });
    return false;
  }
};

/**
 * Bulk check. Returns Set<providerId> of providers whose breakers are OPEN.
 * One round-trip via MGET — used by the routing service to filter chains.
 */
const getOpenSet = async (providerIds) => {
  if (!providerIds || providerIds.length === 0) {return new Set();}
  try {
    const client = getSharedRedis();
    const keys = providerIds.map(openKey);
    const values = await client.mget(keys);
    const open = new Set();
    values.forEach((v, i) => {
      if (v) {open.add(providerIds[i]);}
    });
    return open;
  } catch (err) {
    logger.debug('Bulk isOpen read failed (non-fatal) — failing open', {
      error: err.message,
    });
    return new Set();
  }
};

/**
 * Manually force the breaker closed. Used by admin UI "reset" action.
 */
const reset = async (providerId) => {
  if (!providerId) {return;}
  const client = getSharedRedis();
  await client.del(failKey(providerId), openKey(providerId));
  logger.info('Provider circuit breaker manually reset', { providerId });
};

module.exports = {
  recordFailure,
  recordSuccess,
  getState,
  isOpen,
  getOpenSet,
  reset,
  // Exposed for tests / observability.
  FAILURE_THRESHOLD,
  WINDOW_SECONDS,
  COOLDOWN_SECONDS,
};
