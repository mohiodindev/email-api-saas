/**
 * Production Startup Validation
 * Fail-fast checks to prevent misconfigured deployments.
 *
 * The system will refuse to start if critical configuration is missing or insecure.
 */

const Redis = require('ioredis');
const config = require('./index');
const logger = require('../utils/logger');

const UNSAFE_JWT_SECRETS = [
  'change-me-in-production',
  'secret',
  'jwt-secret',
  'your-secret-key',
  'test',
  'development',
];

/**
 * Validates critical production configuration.
 * Throws on fatal misconfiguration in production.
 * Logs warnings in development.
 */
const validateProductionConfig = () => {
  const isProduction = config.env === 'production';
  const errors = [];
  const warnings = [];

  // --- JWT Secrets (must be separate) ---
  if (!process.env.ACCESS_TOKEN_SECRET) {
    errors.push('ACCESS_TOKEN_SECRET environment variable is not set');
  } else if (UNSAFE_JWT_SECRETS.includes(process.env.ACCESS_TOKEN_SECRET.toLowerCase())) {
    errors.push('ACCESS_TOKEN_SECRET is set to an unsafe default value');
  } else if (process.env.ACCESS_TOKEN_SECRET.length < 32) {
    errors.push('ACCESS_TOKEN_SECRET must be at least 32 characters long');
  }

  if (!process.env.REFRESH_TOKEN_SECRET) {
    errors.push('REFRESH_TOKEN_SECRET environment variable is not set');
  } else if (UNSAFE_JWT_SECRETS.includes(process.env.REFRESH_TOKEN_SECRET.toLowerCase())) {
    errors.push('REFRESH_TOKEN_SECRET is set to an unsafe default value');
  } else if (process.env.REFRESH_TOKEN_SECRET.length < 32) {
    errors.push('REFRESH_TOKEN_SECRET must be at least 32 characters long');
  }

  if (process.env.ACCESS_TOKEN_SECRET && process.env.REFRESH_TOKEN_SECRET &&
      process.env.ACCESS_TOKEN_SECRET === process.env.REFRESH_TOKEN_SECRET) {
    errors.push('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different values');
  }

  // --- SMTP ---
  if (!config.smtp.host) {
    if (isProduction) {
      errors.push('SMTP_HOST is not configured (required in production)');
    } else {
      warnings.push('SMTP_HOST not set — will use Ethereal test account');
    }
  }

  // --- WEBHOOK_SECRET ---
  if (!process.env.WEBHOOK_SECRET) {
    if (isProduction) {
      errors.push('WEBHOOK_SECRET is not configured (required in production)');
    } else {
      warnings.push('WEBHOOK_SECRET not set — webhook endpoint will reject all requests');
    }
  }

  // --- Redis Connectivity ---
  // We do an async check but can only do a sync validation here,
  // so we validate the config is at least present
  if (!config.redis.host) {
    errors.push('REDIS_HOST is not configured');
  }

  // --- Database ---
  if (!config.db.host) {
    errors.push('DB_HOST is not configured');
  }

  // --- DKIM Encryption Key ---
  if (process.env.DKIM_ENCRYPTION_KEY) {
    if (process.env.DKIM_ENCRYPTION_KEY.length < 32) {
      errors.push('DKIM_ENCRYPTION_KEY must be at least 32 characters long');
    }
  } else if (isProduction) {
    warnings.push('DKIM_ENCRYPTION_KEY not set — DKIM private keys will be stored unencrypted');
  }

  // --- CORS ---
  if (isProduction && config.cors.origin === '*') {
    warnings.push('CORS_ORIGIN is set to wildcard (*) — restrict this in production');
  }

  // Log warnings
  warnings.forEach((w) => {
    logger.warn(`Startup warning: ${w}`);
  });

  // In production, errors are fatal
  if (errors.length > 0) {
    errors.forEach((e) => {
      logger.error(`Startup validation FAILED: ${e}`);
    });

    if (isProduction) {
      logger.error('Aborting startup — fix the configuration errors above');
      process.exit(1);
    } else {
      logger.warn(`${errors.length} configuration issue(s) detected (non-fatal in ${config.env} mode)`);
    }
  } else {
    logger.info('Startup configuration validation passed');
  }
};

/**
 * Test Redis connectivity (async, call after startup).
 */
const testRedisConnection = async () => {
  const client = new Redis({
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password,
    maxRetriesPerRequest: 1,
    connectTimeout: 5000,
    lazyConnect: true,
  });

  try {
    await client.connect();
    await client.ping();
    logger.info('Redis connection verified', { host: config.redis.host, port: config.redis.port });
    await client.quit();
    return true;
  } catch (err) {
    logger.error('Redis connection failed', {
      host: config.redis.host,
      port: config.redis.port,
      error: err.message,
    });
    await client.quit().catch(() => {});

    if (config.env === 'production') {
      logger.error('Aborting — Redis is required in production');
      process.exit(1);
    }
    return false;
  }
};

module.exports = {
  validateProductionConfig,
  testRedisConnection,
};
