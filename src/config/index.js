const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const config = {
  env: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT, 10) || 3000,
  host: process.env.HOST || "0.0.0.0",

  db: {
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    name: process.env.DB_NAME || "email_api_saas",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "root",
    pool: {
      min: parseInt(process.env.DB_POOL_MIN, 10) || 2,
      max: parseInt(process.env.DB_POOL_MAX, 10) || 10,
    },
  },

  smtp: {
    host: process.env.SMTP_HOST || "",
    port: parseInt(process.env.SMTP_PORT, 10) || 25,
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER || "",
      pass: process.env.SMTP_PASS || "",
    },
  },

  jwt: {
    accessSecret:
      process.env.ACCESS_TOKEN_SECRET || "change-me-access-in-production",
    refreshSecret:
      process.env.REFRESH_TOKEN_SECRET || "change-me-refresh-in-production",
    expiresIn: process.env.JWT_EXPIRES_IN || "24h",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  },

  unsubscribe: {
    baseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
    secret: process.env.UNSUBSCRIBE_SECRET || "change-me-unsubscribe-secret",
  },

  dkim: {
    encryptionKey: process.env.DKIM_ENCRYPTION_KEY || "",
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
  },

  redis: {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },

  cors: {
    origin: process.env.CORS_ORIGIN || "*",
  },

  admin: {
    secret: process.env.ADMIN_SECRET,
    jwtSecret: process.env.ADMIN_JWT_SECRET || 'change-me-admin-jwt-secret-32chars',
    jwtExpiresIn: process.env.ADMIN_JWT_EXPIRES_IN || '4h',
  },

  log: {
    level: process.env.LOG_LEVEL || "info",
  },
};

module.exports = config;
