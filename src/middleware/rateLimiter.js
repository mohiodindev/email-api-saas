/**
 * Per-Second Rate Limiter Middleware
 * Redis-based fixed-window rate limiting per API key
 * Enforces rate_limit_per_second from user's plan BEFORE email queueing
 *
 * Redis Key Format: rate_limit:{apiKeyId}:{current_second}
 * Algorithm: Fixed-window counter per second
 */

const Redis = require('ioredis');
const { redisConnection } = require('../config/redis');
const userPlanRepository = require('../repositories/userPlanRepository');
const { AppError } = require('./errorHandler');
const logger = require('../utils/logger');

let redis = null;

/**
 * Get or create Redis client for rate limiting
 * Separate from BullMQ's connection (avoids maxRetriesPerRequest: null)
 */
const getRedisClient = () => {
  if (!redis) {
    redis = new Redis({
      host: redisConnection.host,
      port: redisConnection.port,
      password: redisConnection.password,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(times * 100, 3000),
    });

    redis.on('error', (err) => {
      logger.error('Rate limiter Redis error', { error: err.message });
    });
  }
  return redis;
};

/**
 * Rate limit middleware for email sending
 * Must be placed AFTER apiKeyAuth middleware (requires req.apiKey)
 *
 * Flow:
 * 1. Extract api_key from request (set by apiKeyAuth middleware)
 * 2. Identify user_id and plan
 * 3. Get rate_limit_per_second from plans table
 * 4. Generate Redis key: rate_limit:{apiKeyId}:{current_unix_second}
 * 5. INCR Redis counter
 * 6. Set EXPIRE to 2 seconds (current + buffer)
 * 7. If counter > rate_limit_per_second → HTTP 429
 * 8. If under limit → continue to next middleware
 */
const rateLimitPerSecond = async (req, res, next) => {
  try {
    const { id: apiKeyId, userId } = req.apiKey;

    // Get user's plan to read rate_limit_per_second
    const userPlan = await userPlanRepository.getUserPlan(userId);
    if (!userPlan) {
      return next(new AppError('No active plan found.', 403, 'NO_ACTIVE_PLAN'));
    }

    const rateLimit = userPlan.rate_limit_per_second;

    // If no rate limit configured (0 or null), skip
    if (!rateLimit || rateLimit <= 0) {
      return next();
    }

    const client = getRedisClient();
    await client.connect().catch(() => {}); // no-op if already connected

    const currentSecond = Math.floor(Date.now() / 1000);
    const redisKey = `rate_limit:${apiKeyId}:${currentSecond}`;

    // Atomic INCR + conditional EXPIRE
    const currentCount = await client.incr(redisKey);

    // Set TTL on first request in this window (when count becomes 1)
    if (currentCount === 1) {
      await client.expire(redisKey, 2);
    }

    if (currentCount > rateLimit) {
      // Log every rate limit violation
      logger.warn('Rate limit per second exceeded', {
        api_key: apiKeyId,
        user_id: userId,
        domain: req.apiKey.domainName,
        timestamp: new Date().toISOString(),
        rate_limit: rateLimit,
        attempted_count: currentCount,
      });

      throw new AppError(
        'Too many requests per second.',
        429,
        'RATE_LIMIT_PER_SECOND_EXCEEDED',
        { retry_after: 1 },
      );
    }

    next();
  } catch (err) {
    // If it's our rate limit error, pass it through
    if (err instanceof AppError) {
      return next(err);
    }

    // Redis failure: log and allow request (fail-open to avoid blocking sends)
    logger.error('Rate limiter error, allowing request', { error: err.message });
    next();
  }
};

/**
 * Close Redis connection (for graceful shutdown)
 */
const closeRateLimiter = async () => {
  if (redis) {
    await redis.quit();
    redis = null;
  }
};

module.exports = { rateLimitPerSecond, closeRateLimiter };
