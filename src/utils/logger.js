/**
 * Production-grade structured JSON logger
 * Supports log levels, request ID correlation, and process metadata.
 * Output is newline-delimited JSON (ndjson) — compatible with log aggregators.
 */

const config = require('../config');

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const currentLevel = LOG_LEVELS[config.log.level] || LOG_LEVELS.info;
const serviceName = 'email-api-saas';
const pid = process.pid;

const formatMessage = (level, message, meta = {}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: serviceName,
    pid,
    message,
  };

  // Include request ID if available (set by requestId middleware)
  if (meta.requestId) {
    entry.requestId = meta.requestId;
    delete meta.requestId;
  }

  // Spread remaining meta fields
  if (Object.keys(meta).length > 0) {
    Object.assign(entry, meta);
  }

  return JSON.stringify(entry);
};

const logger = {
  error: (message, meta = {}) => {
    if (currentLevel >= LOG_LEVELS.error) {
      console.error(formatMessage('error', message, meta));
    }
  },
  warn: (message, meta = {}) => {
    if (currentLevel >= LOG_LEVELS.warn) {
      console.warn(formatMessage('warn', message, meta));
    }
  },
  info: (message, meta = {}) => {
    if (currentLevel >= LOG_LEVELS.info) {
      console.log(formatMessage('info', message, meta));
    }
  },
  debug: (message, meta = {}) => {
    if (currentLevel >= LOG_LEVELS.debug) {
      console.log(formatMessage('debug', message, meta));
    }
  },
};

module.exports = logger;
