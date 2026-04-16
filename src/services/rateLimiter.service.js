/**
 * Rate Limiter Service
 * Redis token bucket algorithm for per-user per-second rate limiting.
 *
 * Uses a Lua script for atomic token acquisition.
 * Supports burst traffic by allowing token accumulation up to the rate limit.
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
      logger.error('Rate limiter Redis error', { error: err.message });
    });
  }
  return redis;
};

/**
 * Lua script for atomic token bucket.
 *
 * KEYS[1] = rate:user:{userId}
 * ARGV[1] = maxTokens (rate_limit_per_second)
 * ARGV[2] = refillRate (tokens per second, same as maxTokens)
 * ARGV[3] = now (current time in milliseconds)
 *
 * Returns:
 *   1 = token acquired (allowed)
 *   0 = no tokens available (rejected)
 *  -remainingMs = milliseconds until next token available (for delay scheduling)
 */
const TOKEN_BUCKET_SCRIPT = `
local key = KEYS[1]
local maxTokens = tonumber(ARGV[1])
local refillRate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

local data = redis.call('HMGET', key, 'tokens', 'lastRefill')
local tokens = tonumber(data[1])
local lastRefill = tonumber(data[2])

if tokens == nil then
  -- First request: initialize bucket full
  tokens = maxTokens
  lastRefill = now
end

-- Calculate tokens to add based on elapsed time
local elapsed = (now - lastRefill) / 1000.0
local newTokens = elapsed * refillRate
tokens = math.min(maxTokens, tokens + newTokens)
lastRefill = now

if tokens >= 1 then
  tokens = tokens - 1
  redis.call('HMSET', key, 'tokens', tostring(tokens), 'lastRefill', tostring(lastRefill))
  redis.call('EXPIRE', key, 60)
  return 1
else
  -- Calculate ms until next token
  local deficit = 1 - tokens
  local waitMs = math.ceil((deficit / refillRate) * 1000)
  redis.call('HMSET', key, 'tokens', tostring(tokens), 'lastRefill', tostring(lastRefill))
  redis.call('EXPIRE', key, 60)
  return -waitMs
end
`;

/**
 * Attempt to acquire a rate limit token for a user.
 *
 * @param {string} userId - The user ID
 * @param {number} ratePerSecond - Max emails per second from the user's plan
 * @returns {Promise<{allowed: boolean, retryAfterMs: number|null}>}
 */
const acquireToken = async (userId, ratePerSecond) => {
  if (!ratePerSecond || ratePerSecond <= 0) {
    // No rate limit defined — allow by default
    return { allowed: true, retryAfterMs: null };
  }

  const client = getRedis();
  const key = `rate:user:${userId}`;
  const now = Date.now();

  try {
    const result = await client.eval(
      TOKEN_BUCKET_SCRIPT,
      1,
      key,
      ratePerSecond,
      ratePerSecond,
      now,
    );

    if (result === 1) {
      return { allowed: true, retryAfterMs: null };
    }

    // result is negative ms until next token
    const retryAfterMs = Math.abs(result);
    logger.debug('Rate limit applied', { userId, retryAfterMs, ratePerSecond });
    return { allowed: false, retryAfterMs };
  } catch (err) {
    // If Redis is down, fail open to avoid blocking all sends
    logger.error('Rate limiter Redis error — failing open', {
      userId,
      error: err.message,
    });
    return { allowed: true, retryAfterMs: null };
  }
};

/**
 * Close the rate limiter Redis connection gracefully.
 */
const close = async () => {
  if (redis) {
    await redis.quit();
    redis = null;
  }
};

module.exports = { acquireToken, close };
