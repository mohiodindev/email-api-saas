/**
 * Standalone LMTP Server Process
 *
 * Run: `node src/lmtp.js`
 * Postfix config expects this to listen on /var/run/email-api/lmtp.sock
 * (see infrastructure/postfix/main.cf).
 */

const logger = require('./utils/logger');
const { testConnection, closePool } = require('./config/database');
const inboundEmail = require('./services/inboundEmail.service');

let server = null;

const run = async () => {
  logger.info('Starting LMTP server', { pid: process.pid });
  await testConnection();
  server = await inboundEmail.start();
};

const shutdown = async (signal) => {
  logger.info(`${signal} received. Shutting down LMTP server…`);
  try {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closePool();
  } finally {
    process.exit(0);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error('LMTP unhandled rejection', { reason: reason?.toString() });
});
process.on('uncaughtException', (error) => {
  logger.error('LMTP uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

run().catch((err) => {
  logger.error('Failed to start LMTP server', { error: err.message, stack: err.stack });
  process.exit(1);
});
