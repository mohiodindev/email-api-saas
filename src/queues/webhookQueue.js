/**
 * Webhook Queue
 * BullMQ queue for outbound webhook delivery with exponential retries.
 */

const { Queue } = require('bullmq');
const { redisConnection } = require('../config/redis');
const logger = require('../utils/logger');

const WEBHOOK_QUEUE_NAME = 'webhookQueue';

const webhookQueue = new Queue(WEBHOOK_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 8,
    backoff: {
      type: 'exponential',
      delay: 10000, // 10s → 20s → 40s → 80s → 2m40s → 5m20s → 10m40s → 21m20s
    },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  },
});

webhookQueue.on('error', (err) => {
  logger.error('Webhook queue error', { error: err.message });
});

/**
 * Add a webhook delivery job.
 * `data` should be { eventId } — the worker hydrates the full payload from DB.
 */
const addWebhookJob = async ({ eventId }) => {
  const job = await webhookQueue.add('deliver-webhook', { eventId }, {
    jobId: eventId, // idempotency: one job per webhook_event row
  });
  logger.debug('Webhook job queued', { jobId: job.id, eventId });
  return job;
};

module.exports = {
  webhookQueue,
  addWebhookJob,
  WEBHOOK_QUEUE_NAME,
};
