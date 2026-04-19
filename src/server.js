const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');
const { testConnection, closePool } = require('./config/database');
const { createEmailWorker } = require('./workers/email.worker');
const { closeSharedRedis } = require('./config/redisClient');
const { emailQueue } = require('./queues/emailQueue');
const logRetentionJob = require('./jobs/logRetention.job');
const { validateProductionConfig, testRedisConnection } = require('./config/startup');

let emailWorker = null;

// ─── Production Safety Checks ───────────────────────────────────
validateProductionConfig();

const server = app.listen(config.port, config.host, async () => {
  logger.info('Server started', {
    port: config.port,
    host: config.host,
    env: config.env,
    pid: process.pid,
  });

  // Test database connection on startup
  await testConnection();

  // Test Redis connection on startup
  await testRedisConnection();

  // Start email worker in-process unless WORKER_STANDALONE=true
  // In production, prefer running `node src/worker.js` as a separate process
  if (process.env.WORKER_STANDALONE !== 'true') {
    emailWorker = createEmailWorker();
    logger.info('Email worker started in-process (set WORKER_STANDALONE=true for isolation)');
  } else {
    logger.info('Worker standalone mode — worker not started in API process');
  }

  // Start log retention cleanup job (BullMQ repeatable, every 6 hours)
  logRetentionJob.start().catch((err) => {
    logger.warn('Failed to start log retention job (non-fatal)', { error: err.message });
  });
});

// ─── Graceful Shutdown ──────────────────────────────────────────
const gracefulShutdown = (signal) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);

  server.close(async (err) => {
    if (err) {
      logger.error('Error during server close', { error: err.message });
      process.exit(1);
    }

    // Close email worker if running in-process
    if (emailWorker) {
      await emailWorker.close();
      logger.info('Email worker closed');
    }

    // Close shared Redis connection
    await closeSharedRedis();

    // Stop log retention job
    await logRetentionJob.stop();

    // Close BullMQ queue
    await emailQueue.close();

    // Close database pool
    await closePool();

    logger.info('Server closed. Process terminating...');
    process.exit(0);
  });

  // Force close after 10 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// ─── Unhandled Error Catching ───────────────────────────────────
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection', { reason: reason?.toString() });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

module.exports = server;
