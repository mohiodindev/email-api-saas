/**
 * Log Retention Cleanup Job
 * BullMQ repeatable job that deletes email_logs older than the plan's retention period.
 * Runs every 6 hours via BullMQ scheduler (persistent across restarts).
 */

const { Queue, Worker } = require('bullmq');
const { redisConnection } = require('../config/redis');
const { query } = require('../config/database');
const logger = require('../utils/logger');

const DEFAULT_RETENTION_DAYS = 30;
const BATCH_SIZE = 1000;
const QUEUE_NAME = 'maintenanceQueue';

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

let maintenanceQueue = null;
let maintenanceWorker = null;

/**
 * Start the log retention cleanup as a BullMQ repeatable job.
 * Survives process restarts (state persisted in Redis).
 */
const start = async () => {
  maintenanceQueue = new Queue(QUEUE_NAME, { connection: redisConnection });

  // Add repeatable job — runs every 6 hours
  await maintenanceQueue.add('log-retention', {}, {
    repeat: { every: 6 * 60 * 60 * 1000 },
    jobId: 'log-retention-recurring',
    removeOnComplete: { count: 10 },
    removeOnFail: { count: 50 },
  });

  // Create worker to process the job
  maintenanceWorker = new Worker(QUEUE_NAME, async (job) => {
    if (job.name === 'log-retention') {
      return cleanupOldLogs();
    }
  }, {
    connection: redisConnection,
    concurrency: 1,
  });

  maintenanceWorker.on('failed', (job, err) => {
    logger.error('Maintenance job failed', { jobName: job?.name, error: err.message });
  });

  logger.info('Log retention BullMQ repeatable job scheduled (every 6 hours)');
};

const stop = async () => {
  if (maintenanceWorker) {
    await maintenanceWorker.close();
    maintenanceWorker = null;
  }
  if (maintenanceQueue) {
    await maintenanceQueue.close();
    maintenanceQueue = null;
  }
};

module.exports = { cleanupOldLogs, start, stop };
