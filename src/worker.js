/**
 * Standalone Email Worker Process
 *
 * Runs the email worker as an independent Node.js process, isolated from the API server.
 * This prevents worker crashes from taking down the API, and allows independent scaling.
 *
 * Usage:
 *   node src/worker.js
 *
 * In production, run this as a separate process/container alongside the API server.
 */

const config = require('./config');
const logger = require('./utils/logger');
const { testConnection, closePool } = require('./config/database');
const { createEmailWorker } = require('./workers/email.worker');
const { createWebhookWorker } = require('./workers/webhook.worker');
const rateLimiter = require('./services/rateLimiter.service');
const quotaService = require('./services/quota.service');

let emailWorker = null;
let webhookWorker = null;

const startWorker = async () => {
  logger.info('Starting standalone worker process (email + webhook)', {
    pid: process.pid,
    env: config.env,
  });

  await testConnection();

  emailWorker = createEmailWorker();
  webhookWorker = createWebhookWorker();

  logger.info('Standalone worker process running', { pid: process.pid });
};

// ─── Graceful Shutdown ──────────────────────────────────────────
const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received. Shutting down worker...`);

  if (emailWorker) {
    await emailWorker.close();
    logger.info('Email worker closed');
  }
  if (webhookWorker) {
    await webhookWorker.close();
    logger.info('Webhook worker closed');
  }

  // Close Redis connections
  await rateLimiter.close();
  await quotaService.close();

  // Close database pool
  await closePool();

  logger.info('Worker process terminated cleanly');
  process.exit(0);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('Worker unhandled rejection', { reason: reason?.toString() });
});

process.on('uncaughtException', (error) => {
  logger.error('Worker uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

startWorker().catch((err) => {
  logger.error('Failed to start worker', { error: err.message, stack: err.stack });
  process.exit(1);
});
