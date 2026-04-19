/**
 * Queue Monitoring Job
 *
 * Periodically polls every registered BullMQ queue and fires an operator
 * alert (via src/services/monitoringAlert.service.js) when either:
 *
 *   - total queue length (waiting + active + delayed + waiting-children)
 *     exceeds MONITORING_QUEUE_LENGTH_THRESHOLD, or
 *   - failed jobs count exceeds MONITORING_FAILED_JOBS_THRESHOLD.
 *
 * Alerts are deduped per `(queue, metric)` pair via a Redis cooldown so a
 * sustained problem produces one alert per cooldown window, not one per
 * polling interval.
 *
 * Lifecycle (mirrors logRetention.job):
 *   start(intervalMs?)  → begin periodic checks
 *   stop()              → cancel interval
 *   checkOnce()         → single pass (useful for tests / health endpoints)
 */

const { emailQueue, EMAIL_QUEUE_NAME } = require('../queues/emailQueue');
const { webhookQueue, WEBHOOK_QUEUE_NAME } = require('../queues/webhookQueue');
const monitoringAlert = require('../services/monitoringAlert.service');
const config = require('../config');
const logger = require('../utils/logger');

// Registry: add new queues here to include them in the sweep.
const QUEUES = [
  { name: EMAIL_QUEUE_NAME, queue: emailQueue },
  { name: WEBHOOK_QUEUE_NAME, queue: webhookQueue },
];

/**
 * Poll one queue and fire alerts as needed.
 * Returns the raw counts for logging.
 */
const checkQueue = async ({ name, queue }) => {
  let counts;
  try {
    counts = await queue.getJobCounts(
      'waiting',
      'active',
      'delayed',
      'failed',
      'completed',
      'paused',
    );
  } catch (err) {
    logger.warn('Queue monitoring: getJobCounts failed', {
      queue: name,
      error: err.message,
    });
    return null;
  }

  const queueLength =
    (counts.waiting || 0) +
    (counts.active || 0) +
    (counts.delayed || 0) +
    (counts.paused || 0);

  const { queueLengthThreshold, failedJobsThreshold } = config.monitoring;

  // ─── Queue length alert ──────────────────────────────────────
  if (queueLength > queueLengthThreshold) {
    const severity = queueLength > queueLengthThreshold * 2 ? 'critical' : 'warning';
    await monitoringAlert.fireAlert({
      key: `${name}:queue_length`,
      severity,
      metric: 'queue_length',
      queue: name,
      value: queueLength,
      threshold: queueLengthThreshold,
      details: {
        waiting: counts.waiting || 0,
        active: counts.active || 0,
        delayed: counts.delayed || 0,
        paused: counts.paused || 0,
      },
    });
  }

  // ─── Failed jobs alert ───────────────────────────────────────
  if ((counts.failed || 0) > failedJobsThreshold) {
    const severity =
      counts.failed > failedJobsThreshold * 2 ? 'critical' : 'warning';
    await monitoringAlert.fireAlert({
      key: `${name}:failed_jobs`,
      severity,
      metric: 'failed_jobs',
      queue: name,
      value: counts.failed,
      threshold: failedJobsThreshold,
      details: {
        completed: counts.completed || 0,
        waiting: counts.waiting || 0,
        active: counts.active || 0,
      },
    });
  }

  return { queue: name, counts, queueLength };
};

/**
 * One monitoring pass across every registered queue.
 */
const checkOnce = async () => {
  const results = [];
  for (const q of QUEUES) {
    const r = await checkQueue(q);
    if (r) {results.push(r);}
  }

  logger.info('Queue monitoring pass complete', {
    queues: results.map((r) => ({
      queue: r.queue,
      length: r.queueLength,
      failed: r.counts.failed || 0,
      completed: r.counts.completed || 0,
    })),
  });

  return results;
};

let intervalHandle = null;

/**
 * Start periodic monitoring.
 * @param {number} [intervalMs] override the configured interval
 */
const start = (intervalMs = config.monitoring.intervalMs) => {
  if (intervalHandle) {return;} // already running

  // Fire one pass immediately so fresh problems aren't hidden by the first interval.
  checkOnce().catch((err) =>
    logger.warn('Queue monitoring first pass failed', { error: err.message }),
  );

  intervalHandle = setInterval(() => {
    checkOnce().catch((err) =>
      logger.warn('Queue monitoring interval pass failed', { error: err.message }),
    );
  }, intervalMs);
  // Don't keep Node.js alive just for this timer during graceful shutdown.
  if (typeof intervalHandle.unref === 'function') {intervalHandle.unref();}

  logger.info('Queue monitoring job scheduled', {
    intervalMs,
    queueLengthThreshold: config.monitoring.queueLengthThreshold,
    failedJobsThreshold: config.monitoring.failedJobsThreshold,
    alertUrlConfigured: monitoringAlert.isEnabled(),
  });
};

const stop = () => {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
};

module.exports = {
  start,
  stop,
  checkOnce,
  checkQueue,
  // Exposed so tests can inject a custom queue list if needed
  QUEUES,
};
