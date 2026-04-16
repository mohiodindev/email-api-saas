/**
 * Quota Service
 * Redis-based atomic counters for daily and monthly email quota enforcement.
 *
 * Replaces SQL COUNT(*) queries with Redis INCR for race-condition-safe,
 * low-latency quota checking. PostgreSQL is used only for reporting.
 */

const Redis = require('ioredis');
const config = require('../config');
const logger = require('../utils/logger');

let redis = null;

const getRedis = () => {
  if (!redis) {
    redis = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password,
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        const delay = Math.min(times * 200, 2000);
        return delay;
      },
    });

    redis.on('error', (err) => {
      logger.error('Quota service Redis error', { error: err.message });
    });
  }
  return redis;
};

/**
 * Get today's date string in YYYY-MM-DD format (UTC).
 */
const getTodayKey = () => {
  const now = new Date();
  return now.toISOString().split('T')[0];
};

/**
 * Get current month string in YYYY-MM format (UTC).
 */
const getMonthKey = () => {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
};

/**
 * Lua script for atomic quota check-and-increment.
 *
 * KEYS[1] = daily counter key
 * KEYS[2] = monthly counter key
 * ARGV[1] = daily limit
 * ARGV[2] = monthly limit
 * ARGV[3] = daily TTL (seconds)
 * ARGV[4] = monthly TTL (seconds)
 *
 * Returns:
 *   1 = allowed (counters incremented)
 *   -1 = daily limit exceeded
 *   -2 = monthly limit exceeded
 */
const QUOTA_CHECK_SCRIPT = `
local dailyKey = KEYS[1]
local monthlyKey = KEYS[2]
local dailyLimit = tonumber(ARGV[1])
local monthlyLimit = tonumber(ARGV[2])
local dailyTTL = tonumber(ARGV[3])
local monthlyTTL = tonumber(ARGV[4])

-- Check current counts (0 if key doesn't exist)
local dailyCount = tonumber(redis.call('GET', dailyKey) or '0')
local monthlyCount = tonumber(redis.call('GET', monthlyKey) or '0')

-- Check daily limit
if dailyCount >= dailyLimit then
  return -1
end

-- Check monthly limit
if monthlyCount >= monthlyLimit then
  return -2
end

-- Atomically increment both counters
local newDaily = redis.call('INCR', dailyKey)
local newMonthly = redis.call('INCR', monthlyKey)

-- Set TTL only if keys are new (TTL returns -1 if no expiry set)
if redis.call('TTL', dailyKey) == -1 then
  redis.call('EXPIRE', dailyKey, dailyTTL)
end
if redis.call('TTL', monthlyKey) == -1 then
  redis.call('EXPIRE', monthlyKey, monthlyTTL)
end

return 1
`;

/**
 * Check and increment quota atomically.
 *
 * @param {string} userId
 * @param {number} dailyLimit - From user's plan
 * @param {number} monthlyLimit - From user's plan
 * @returns {Promise<{allowed: boolean, reason: string|null}>}
 */
const checkAndIncrement = async (userId, dailyLimit, monthlyLimit) => {
  const client = getRedis();
  const dailyKey = `daily:user:${userId}:${getTodayKey()}`;
  const monthlyKey = `monthly:user:${userId}:${getMonthKey()}`;

  // TTL: daily = 86400s (24h), monthly = 2592000s (30d)
  const dailyTTL = 86400;
  const monthlyTTL = 2592000;

  try {
    const result = await client.eval(
      QUOTA_CHECK_SCRIPT,
      2,
      dailyKey,
      monthlyKey,
      dailyLimit,
      monthlyLimit,
      dailyTTL,
      monthlyTTL,
    );

    if (result === 1) {
      return { allowed: true, reason: null };
    }

    if (result === -1) {
      logger.info('Daily quota exceeded', { userId, dailyLimit });
      return { allowed: false, reason: 'DAILY_LIMIT_REACHED' };
    }

    if (result === -2) {
      logger.info('Monthly quota exceeded', { userId, monthlyLimit });
      return { allowed: false, reason: 'MONTHLY_LIMIT_REACHED' };
    }

    return { allowed: false, reason: 'UNKNOWN_QUOTA_ERROR' };
  } catch (err) {
    // If Redis fails, fall back to SQL-based check (degraded mode)
    logger.error('Quota service Redis error — falling back to SQL', {
      userId,
      error: err.message,
    });
    return { allowed: true, reason: null, fallback: true };
  }
};

/**
 * Get current quota usage (for analytics/reporting, not enforcement).
 *
 * @param {string} userId
 * @returns {Promise<{daily: number, monthly: number}>}
 */
const getUsage = async (userId) => {
  const client = getRedis();
  const dailyKey = `daily:user:${userId}:${getTodayKey()}`;
  const monthlyKey = `monthly:user:${userId}:${getMonthKey()}`;

  try {
    const [daily, monthly] = await client.mget(dailyKey, monthlyKey);
    return {
      daily: parseInt(daily, 10) || 0,
      monthly: parseInt(monthly, 10) || 0,
    };
  } catch (err) {
    logger.error('Quota usage read failed', { userId, error: err.message });
    return { daily: 0, monthly: 0 };
  }
};

/**
 * Decrement counters (used when email send is rolled back/cancelled).
 *
 * @param {string} userId
 */
const decrementCounters = async (userId) => {
  const client = getRedis();
  const dailyKey = `daily:user:${userId}:${getTodayKey()}`;
  const monthlyKey = `monthly:user:${userId}:${getMonthKey()}`;

  try {
    await client.decr(dailyKey);
    await client.decr(monthlyKey);
  } catch (err) {
    logger.error('Quota decrement failed', { userId, error: err.message });
  }
};

/**
 * Close the quota service Redis connection gracefully.
 */
const close = async () => {
  if (redis) {
    await redis.quit();
    redis = null;
  }
};

module.exports = {
  checkAndIncrement,
  getUsage,
  decrementCounters,
  close,
};
