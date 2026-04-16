/**
 * Log Retention Cleanup Job
 * Periodically deletes email_logs older than the plan's retention period.
 * Runs on an interval (default: every 6 hours).
 */

const { query } = require('../config/database');
const logger = require('../utils/logger');

const DEFAULT_RETENTION_DAYS = 30;
const BATCH_SIZE = 1000;

/**
 * Delete email logs older than retentionDays for each user.
 * Processes in batches to avoid long-running transactions.
 */
const cleanupOldLogs = async () => {
  logger.info('Log retention cleanup started');

  try {
    // Get distinct retention policies per user
    const plans = await query(`
      SELECT up.user_id, COALESCE(p.log_retention_days, $1) AS retention_days
      FROM user_plans up
      JOIN plans p ON up.plan_id = p.id
    `, [DEFAULT_RETENTION_DAYS]);

    let totalDeleted = 0;

    for (const plan of plans.rows) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - plan.retention_days);

      let deletedInBatch = BATCH_SIZE;

      // Delete in batches to avoid holding locks
      while (deletedInBatch === BATCH_SIZE) {
        const result = await query(`
          DELETE FROM email_logs
          WHERE id IN (
            SELECT id FROM email_logs
            WHERE user_id = $1 AND created_at < $2
            LIMIT $3
          )
        `, [plan.user_id, cutoff.toISOString(), BATCH_SIZE]);

        deletedInBatch = result.rowCount;
        totalDeleted += deletedInBatch;
      }
    }

    logger.info('Log retention cleanup completed', { totalDeleted });
    return totalDeleted;
  } catch (err) {
    logger.error('Log retention cleanup failed', { error: err.message });
    throw err;
  }
};

let intervalHandle = null;

/**
 * Start the log retention cleanup on a recurring interval.
 * @param {number} intervalMs - Interval in milliseconds (default: 6 hours)
 */
const start = (intervalMs = 6 * 60 * 60 * 1000) => {
  // Run immediately on start, then on interval
  cleanupOldLogs().catch(() => {});
  intervalHandle = setInterval(() => {
    cleanupOldLogs().catch(() => {});
  }, intervalMs);
  logger.info('Log retention cleanup job scheduled', { intervalMs });
};

const stop = () => {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
};

module.exports = { cleanupOldLogs, start, stop };
