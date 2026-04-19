/**
 * Webhook Worker
 * BullMQ worker that delivers webhook events to tenant HTTP endpoints.
 */

const { Worker } = require('bullmq');
const { redisConnection } = require('../config/redis');
const webhookDispatcher = require('../services/webhookDispatcher.service');
const logger = require('../utils/logger');
const { WEBHOOK_QUEUE_NAME } = require('../queues/webhookQueue');

const processWebhookJob = async (job) => {
  const { eventId } = job.data;
  return webhookDispatcher.deliverEvent(eventId, job.attemptsMade);
};

const createWebhookWorker = () => {
  const concurrency = parseInt(process.env.WEBHOOK_WORKER_CONCURRENCY, 10) || 10;

  const worker = new Worker(WEBHOOK_QUEUE_NAME, processWebhookJob, {
    connection: redisConnection,
    concurrency,
  });

  worker.on('completed', (job, result) => {
    logger.debug('Webhook job completed', {
      jobId: job.id,
      eventId: job.data.eventId,
      status: result?.status,
    });
  });

  worker.on('failed', (job, err) => {
    logger.warn('Webhook job failed attempt', {
      jobId: job?.id,
      eventId: job?.data?.eventId,
      attempt: job?.attemptsMade,
      error: err.message,
    });
  });

  worker.on('error', (err) => {
    logger.error('Webhook worker error', { error: err.message });
  });

  logger.info('Webhook worker started', { concurrency, queue: WEBHOOK_QUEUE_NAME });
  return worker;
};

module.exports = { createWebhookWorker, processWebhookJob };
