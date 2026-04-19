/**
 * Mailbox Quota Service
 *
 * Per-mailbox daily + monthly send counters backed by Redis. Mirrors the
 * per-user quota.service.js but scoped to a mailbox identity:
 *
 *   Redis keys:
 *     daily:mailbox:{mailboxId}:YYYY-MM-DD    (TTL = 24h)
 *     monthly:mailbox:{mailboxId}:YYYY-MM     (TTL = 31d)
 *
 * Enforcement semantics:
 *   - `daily_send_limit`  and `monthly_send_limit` columns on the mailbox
 *     row supply the caps.
 *   - A cap of 0 means "unlimited" — check is skipped entirely for that
 *     dimension. This is an explicit escape hatch for service mailboxes.
 *   - On Redis outage we fail-open (never block tenant sends over an
 *     infra failure); the long-term ledger in email_logs can still be used
 *     for post-facto reconciliation.
 */

const { getSharedRedis } = require('../config/redisClient');
const logger = require('../utils/logger');

const DEFAULT_DAILY =
  parseInt(process.env.MAILBOX_DEFAULT_DAILY_LIMIT, 10) || 1000;
const DEFAULT_MONTHLY =
  parseInt(process.env.MAILBOX_DEFAULT_MONTHLY_LIMIT, 10) || 30000;

const DAY_TTL_SECONDS = 86400;      // 24h
const MONTH_TTL_SECONDS = 2678400;  // 31d

const todayKey = () => new Date().toISOString().split('T')[0];
const monthKey = () => {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
};

const dailyRedisKey = (mailboxId) =>
  `daily:mailbox:${mailboxId}:${todayKey()}`;
const monthlyRedisKey = (mailboxId) =>
  `monthly:mailbox:${mailboxId}:${monthKey()}`;

/**
 * Atomic check + increment Lua.
 *
 * KEYS[1] = daily counter key
 * KEYS[2] = monthly counter key
 * ARGV[1] = dailyLimit  (0 = unlimited → skip check)
 * ARGV[2] = monthlyLimit (0 = unlimited → skip check)
 * ARGV[3] = dailyTTL seconds
 * ARGV[4] = monthlyTTL seconds
 *
 * Returns:
 *    1  allowed and both counters incremented
 *   -1  daily limit reached (nothing incremented)
 *   -2  monthly limit reached (nothing incremented)
 */
const QUOTA_SCRIPT = `
local dailyKey     = KEYS[1]
local monthlyKey   = KEYS[2]
local dailyLimit   = tonumber(ARGV[1])
local monthlyLimit = tonumber(ARGV[2])
local dailyTTL     = tonumber(ARGV[3])
local monthlyTTL   = tonumber(ARGV[4])

local dailyCount   = tonumber(redis.call('GET', dailyKey)   or '0')
local monthlyCount = tonumber(redis.call('GET', monthlyKey) or '0')

if dailyLimit > 0 and dailyCount >= dailyLimit then
  return -1
end
if monthlyLimit > 0 and monthlyCount >= monthlyLimit then
  return -2
end

redis.call('INCR', dailyKey)
redis.call('INCR', monthlyKey)

if redis.call('TTL', dailyKey) == -1 then
  redis.call('EXPIRE', dailyKey, dailyTTL)
end
if redis.call('TTL', monthlyKey) == -1 then
  redis.call('EXPIRE', monthlyKey, monthlyTTL)
end

return 1
`;

/**
 * Resolve effective caps from a mailbox row.
 * Column values override env defaults. NULL column (shouldn't happen with
 * the migration defaults, but be defensive) also falls back to env.
 */
const resolveLimits = (mailbox) => {
  const daily =
    mailbox?.daily_send_limit === null || mailbox?.daily_send_limit === undefined
      ? DEFAULT_DAILY
      : Number(mailbox.daily_send_limit);
  const monthly =
    mailbox?.monthly_send_limit === null || mailbox?.monthly_send_limit === undefined
      ? DEFAULT_MONTHLY
      : Number(mailbox.monthly_send_limit);
  return { daily, monthly };
};

/**
 * Atomically check + increment this mailbox's quota counters.
 *
 * @param {{id:string, daily_send_limit?:number, monthly_send_limit?:number}} mailbox
 * @returns {Promise<{allowed: boolean, reason: string|null, limits: object}>}
 */
const checkAndIncrement = async (mailbox) => {
  if (!mailbox?.id) {
    return { allowed: true, reason: null, limits: {} };
  }
  const limits = resolveLimits(mailbox);

  // Both caps disabled → short-circuit.
  if (limits.daily === 0 && limits.monthly === 0) {
    return { allowed: true, reason: null, limits };
  }

  try {
    const client = getSharedRedis();
    const result = await client.eval(
      QUOTA_SCRIPT,
      2,
      dailyRedisKey(mailbox.id),
      monthlyRedisKey(mailbox.id),
      limits.daily,
      limits.monthly,
      DAY_TTL_SECONDS,
      MONTH_TTL_SECONDS,
    );

    if (result === 1) {
      return { allowed: true, reason: null, limits };
    }
    if (result === -1) {
      logger.info('Mailbox daily send limit reached', {
        mailboxId: mailbox.id,
        dailyLimit: limits.daily,
      });
      return {
        allowed: false,
        reason: 'MAILBOX_DAILY_LIMIT_REACHED',
        limits,
      };
    }
    if (result === -2) {
      logger.info('Mailbox monthly send limit reached', {
        mailboxId: mailbox.id,
        monthlyLimit: limits.monthly,
      });
      return {
        allowed: false,
        reason: 'MAILBOX_MONTHLY_LIMIT_REACHED',
        limits,
      };
    }
    return {
      allowed: false,
      reason: 'MAILBOX_QUOTA_UNKNOWN',
      limits,
    };
  } catch (err) {
    // Fail-open: a Redis outage must not DoS tenants.
    logger.error('Mailbox quota Redis error — failing open', {
      mailboxId: mailbox.id,
      error: err.message,
    });
    return { allowed: true, reason: null, limits, fallback: true };
  }
};

/**
 * Roll back the counters if the caller had to abort after a successful
 * check-and-increment (e.g. DB insert into email_logs failed).
 */
const decrementCounters = async (mailboxId) => {
  if (!mailboxId) {return;}
  try {
    const client = getSharedRedis();
    await client.decr(dailyRedisKey(mailboxId));
    await client.decr(monthlyRedisKey(mailboxId));
  } catch (err) {
    logger.warn('Mailbox quota decrement failed (non-fatal)', {
      mailboxId,
      error: err.message,
    });
  }
};

/**
 * Read current usage (for UI / analytics — not enforcement).
 * Returns { daily, monthly, limits }.
 */
const getUsage = async (mailbox) => {
  if (!mailbox?.id) {return { daily: 0, monthly: 0, limits: resolveLimits(mailbox) };}
  try {
    const client = getSharedRedis();
    const [d, m] = await client.mget(
      dailyRedisKey(mailbox.id),
      monthlyRedisKey(mailbox.id),
    );
    return {
      daily: parseInt(d, 10) || 0,
      monthly: parseInt(m, 10) || 0,
      limits: resolveLimits(mailbox),
    };
  } catch (err) {
    logger.debug('Mailbox usage read failed (non-fatal)', {
      mailboxId: mailbox.id,
      error: err.message,
    });
    return { daily: 0, monthly: 0, limits: resolveLimits(mailbox) };
  }
};

module.exports = {
  checkAndIncrement,
  decrementCounters,
  getUsage,
  resolveLimits,
};
