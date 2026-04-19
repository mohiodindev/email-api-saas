/**
 * Admin System Health Service
 * Checks DB, Redis, Queue, and SMTP configuration status.
 */

const { query } = require('../../config/database');
const { getSharedRedis } = require('../../config/redisClient');
const { emailQueue } = require('../../queues/emailQueue');
const config = require('../../config');
const logger = require('../../utils/logger');

/**
 * Get comprehensive system health status
 */
const getSystemHealth = async () => {
  const results = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    checks: {},
  };

  // 1. Database check
  try {
    const start = Date.now();
    await query('SELECT 1');
    results.checks.database = {
      status: 'healthy',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    results.status = 'unhealthy';
    results.checks.database = {
      status: 'unhealthy',
      error: err.message,
    };
  }

  // 2. Redis check
  try {
    const redis = getSharedRedis();
    const start = Date.now();
    await redis.ping();
    results.checks.redis = {
      status: 'healthy',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    results.status = 'unhealthy';
    results.checks.redis = {
      status: 'unhealthy',
      error: err.message,
    };
  }

  // 3. Queue check
  try {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      emailQueue.getWaitingCount(),
      emailQueue.getActiveCount(),
      emailQueue.getCompletedCount(),
      emailQueue.getFailedCount(),
      emailQueue.getDelayedCount(),
    ]);

    results.checks.queue = {
      status: 'healthy',
      counts: { waiting, active, completed, failed, delayed },
    };
  } catch (err) {
    results.status = 'degraded';
    results.checks.queue = {
      status: 'unhealthy',
      error: err.message,
    };
  }

  // 4. SMTP config check (presence only — no live connection test)
  const smtpConfigured = !!(config.smtp.host && config.smtp.host !== '');
  results.checks.smtp = {
    status: smtpConfigured ? 'configured' : 'not_configured',
    host: config.smtp.host || '(not set)',
    port: config.smtp.port,
    secure: config.smtp.secure,
    authConfigured: !!(config.smtp.auth.user),
  };
  if (!smtpConfigured) {
    results.status = 'degraded';
  }

  // 5. User / email stats summary
  try {
    const userStats = await query(
      `SELECT
         COUNT(*)::int as total_users,
         COUNT(*) FILTER (WHERE is_active = true)::int as active_users,
         COUNT(*) FILTER (WHERE is_active = false)::int as suspended_users
       FROM users`,
    );

    const emailStats = await query(
      `SELECT
         COUNT(*)::int as total_emails,
         COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE)::int as emails_today
       FROM email_logs`,
    );

    results.checks.stats = {
      users: userStats.rows[0],
      emails: emailStats.rows[0],
    };
  } catch (err) {
    logger.error('Admin health: stats query failed', { error: err.message });
  }

  return results;
};

module.exports = { getSystemHealth };
