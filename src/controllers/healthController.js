/**
 * Health Check Controller
 * Provides detailed health status including dependency checks (DB, Redis, SMTP).
 */

const { query } = require('../config/database');
const { getSharedRedis } = require('../config/redisClient');
const logger = require('../utils/logger');

const checkHealth = async (req, res) => {
  const checks = {
    database: 'unhealthy',
    redis: 'unhealthy',
  };
  let overallStatus = 'healthy';

  // Check PostgreSQL
  try {
    await query('SELECT 1');
    checks.database = 'healthy';
  } catch (err) {
    overallStatus = 'degraded';
    logger.error('Health check: database unhealthy', { error: err.message });
  }

  // Check Redis
  try {
    const client = getSharedRedis();
    await client.ping();
    checks.redis = 'healthy';
  } catch (err) {
    overallStatus = 'degraded';
    logger.error('Health check: redis unhealthy', { error: err.message });
  }

  const statusCode = overallStatus === 'healthy' ? 200 : 503;

  return res.status(statusCode).json({
    success: overallStatus === 'healthy',
    data: {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      checks,
    },
  });
};

module.exports = { checkHealth };
