/**
 * Redis Configuration
 * Provides shared Redis connection options for BullMQ queues and workers
 */

const config = require('./index');

const redisConnection = {
  host: config.redis?.host || process.env.REDIS_HOST || 'localhost',
  port: config.redis?.port || parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: config.redis?.password || process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null, // Required by BullMQ
};

module.exports = { redisConnection };
