const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');
const { testConnection, closePool } = require('./config/database');
const { createEmailWorker } = require('./workers/email.worker');

let emailWorker = null;

const server = app.listen(config.port, config.host, async () => {
  logger.info('Server started', {
    port: config.port,
    host: config.host,
    env: config.env,
    pid: process.pid,
  });

  // Test database connection on startup
  await testConnection();

  // Start email queue worker
  emailWorker = createEmailWorker();
});

// ─── Graceful Shutdown ──────────────────────────────────────────
const gracefulShutdown = (signal) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);

  server.close(async (err) => {
    if (err) {
      logger.error('Error during server close', { error: err.message });
      process.exit(1);
    }

    // Close email worker
    if (emailWorker) {
      await emailWorker.close();
      logger.info('Email worker closed');
    }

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
