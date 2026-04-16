/**
 * Shared Redis Client
 * Single ioredis instance shared across all services (rate limiter, quota, token blacklist, caching).
 * Consolidates 4+ separate Redis connections into one pool.
 */

const Redis = require('ioredis');
const config = require('./index');
const logger = require('../utils/logger');

let client = null;

const getSharedRedis = () => {
  if (!client) {
    client = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password,
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        return Math.min(times * 200, 2000);
      },
      lazyConnect: false,
    });

    client.on('error', (err) => {
      logger.error('Shared Redis client error', { error: err.message });
    });

    client.on('connect', () => {
      logger.debug('Shared Redis client connected');
    });
  }
  return client;
};

/**
 * Close the shared Redis connection gracefully.
 */
const closeSharedRedis = async () => {
  if (client) {
    await client.quit();
    client = null;
  }
};

module.exports = { getSharedRedis, closeSharedRedis };
