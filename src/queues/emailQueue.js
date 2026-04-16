/**
 * Email Queue
 * BullMQ queue for asynchronous email processing
 */

const { Queue } = require('bullmq');
const { redisConnection } = require('../config/redis');
const logger = require('../utils/logger');

const EMAIL_QUEUE_NAME = 'emailQueue';

const emailQueue = new Queue(EMAIL_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 8,
    backoff: {
      type: 'exponential',
      delay: 30000, // 30s → 1m → 2m → 4m → 8m → 16m → 32m ≈ ~1h total
    },
    removeOnComplete: {
      count: 1000, // Keep last 1000 completed jobs
    },
    removeOnFail: {
      count: 5000, // Keep last 5000 failed jobs for debugging
    },
  },
});

emailQueue.on('error', (err) => {
  logger.error('Email queue error', { error: err.message });
});

/**
 * Add an email job to the queue
 */
const addEmailJob = async (data) => {
  const job = await emailQueue.add('send-email', data, {
    jobId: data.emailLogId, // Prevent duplicate jobs for same email log
  });

  logger.info('Email job added to queue', {
    jobId: job.id,
    emailLogId: data.emailLogId,
    from: data.from,
    to: data.to,
  });

  return job;
};

module.exports = {
  emailQueue,
  addEmailJob,
  EMAIL_QUEUE_NAME,
};
