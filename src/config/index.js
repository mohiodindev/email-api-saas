const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3000,
  host: process.env.HOST || '0.0.0.0',

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    name: process.env.DB_NAME || 'email_api_saas',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'root',
    pool: {
      min: parseInt(process.env.DB_POOL_MIN, 10) || 2,
      max: parseInt(process.env.DB_POOL_MAX, 10) || 10,
    },
  },

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT, 10) || 25,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    },
  },

  jwt: {
    accessSecret:
      process.env.ACCESS_TOKEN_SECRET || 'change-me-access-in-production',
    refreshSecret:
      process.env.REFRESH_TOKEN_SECRET || 'change-me-refresh-in-production',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  unsubscribe: {
    baseUrl: process.env.APP_BASE_URL || 'http://localhost:3000',
    secret: process.env.UNSUBSCRIBE_SECRET || 'change-me-unsubscribe-secret',
  },

  dkim: {
    encryptionKey: process.env.DKIM_ENCRYPTION_KEY || '',
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
  },

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },

  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },

  admin: {
    secret: process.env.ADMIN_SECRET,
    jwtSecret: process.env.ADMIN_JWT_SECRET || 'change-me-admin-jwt-secret-32chars',
    jwtExpiresIn: process.env.ADMIN_JWT_EXPIRES_IN || '4h',
  },

  monitoring: {
    // Operator webhook receiver (Slack/PagerDuty/custom). Leave blank to
    // disable outbound alerting — the job still logs locally.
    alertUrl: process.env.MONITORING_ALERT_URL || '',
    // HMAC-SHA256 signing secret. Required when alertUrl is set.
    alertSecret: process.env.MONITORING_ALERT_SECRET || '',
    // Polling cadence (ms). Default 60s.
    intervalMs: parseInt(process.env.MONITORING_INTERVAL_MS, 10) || 60 * 1000,
    // Cooldown per (queue, metric) to prevent alert storms. Default 5 min.
    cooldownMs: parseInt(process.env.MONITORING_ALERT_COOLDOWN_MS, 10) || 5 * 60 * 1000,
    // Thresholds.
    queueLengthThreshold:
      parseInt(process.env.MONITORING_QUEUE_LENGTH_THRESHOLD, 10) || 10000,
    failedJobsThreshold:
      parseInt(process.env.MONITORING_FAILED_JOBS_THRESHOLD, 10) || 100,
    // HTTP timeout for the alert POST itself.
    timeoutMs: parseInt(process.env.MONITORING_ALERT_TIMEOUT_MS, 10) || 5000,
  },

  s3: {
    // Bucket used for inbound email attachments. Leave blank to disable
    // attachment upload (LMTP service will store metadata only — bytes lost).
    bucket: process.env.S3_BUCKET || '',
    region: process.env.S3_REGION || process.env.AWS_REGION || 'us-east-1',
    // Custom endpoint for MinIO / Cloudflare R2 / DigitalOcean Spaces.
    // Leave blank to use AWS public S3 endpoints.
    endpoint: process.env.S3_ENDPOINT || undefined,
    // Required for MinIO / most non-AWS S3-compatible services.
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    accessKeyId: process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || undefined,
    secretAccessKey:
      process.env.S3_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY ||
      undefined,
    // Optional key prefix inside the bucket (e.g. "attachments/").
    prefix: process.env.S3_PREFIX || 'attachments/',
    // TTL for generated signed download URLs.
    signedUrlTtlSeconds:
      parseInt(process.env.S3_SIGNED_URL_TTL_SECONDS, 10) || 300,
    // Hard cap on any single attachment uploaded (bytes). Default 25 MB.
    maxAttachmentBytes:
      parseInt(process.env.S3_MAX_ATTACHMENT_BYTES, 10) || 25 * 1024 * 1024,
  },

  tracking: {
    enabled: process.env.TRACKING_ENABLED !== 'false',
    baseUrl: process.env.TRACKING_BASE_URL || process.env.APP_BASE_URL || 'http://localhost:3000',
  },

  lmtp: {
    host: process.env.LMTP_HOST || '127.0.0.1',
    port: parseInt(process.env.LMTP_PORT, 10) || 0,
    socketPath: process.env.LMTP_SOCKET_PATH || '/var/run/email-api/lmtp.sock',
    maxSize: parseInt(process.env.LMTP_MAX_SIZE, 10) || 35 * 1024 * 1024,
    dbTimeoutMs: parseInt(process.env.LMTP_DB_TIMEOUT_MS, 10) || 2000,
  },

  workers: {
    standalone: process.env.WORKER_STANDALONE === 'true',
    mailboxRatePerMinute: parseInt(process.env.MAILBOX_RATE_PER_MINUTE, 10) || 60,
  },

  frontendUrl: process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:3000',

  webhook: {
    secret: process.env.WEBHOOK_SECRET || '',
    timeoutMs: parseInt(process.env.WEBHOOK_TIMEOUT_MS, 10) || 10000,
    maxAttempts: parseInt(process.env.WEBHOOK_MAX_ATTEMPTS, 10) || 8,
  },

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  },

  attachments: {
    // Max total attachment size per email (bytes). Default 25 MB.
    maxTotalSize: parseInt(process.env.ATTACHMENT_MAX_TOTAL_SIZE, 10) || 25 * 1024 * 1024,
    // Max individual file count per email.
    maxCount: parseInt(process.env.ATTACHMENT_MAX_COUNT, 10) || 10,
  },

  log: {
    level: process.env.LOG_LEVEL || 'info',
  },
};

module.exports = config;
