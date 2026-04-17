const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const hpp = require('hpp');

const config = require('./config');
const routes = require('./routes');
const setupSwagger = require('./swagger');
const requestId = require('./middleware/requestId');
const { errorHandler } = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const logger = require('./utils/logger');

const app = express();

// ─── Security Middleware ────────────────────────────────────────
app.use(helmet());
app.use(requestId);
// In production, CORS must be explicitly configured (no wildcard)
const corsOrigin =
  config.env === 'production' && config.cors.origin === '*'
    ? false // Block all cross-origin requests if wildcard in production
    : config.cors.origin;
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(hpp());

// ─── Global Rate Limiter ────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests, please try again later.',
    },
  },
});
app.use(globalLimiter);

// ─── Raw Body Capture for Webhooks (MUST be before express.json()) ───
// TASK 5: Webhook signature verification requires raw body
// Capture raw buffer for webhook routes before JSON parsing
app.use((req, res, next) => {
  // Only capture raw body for webhook routes
  if (req.path.includes('/webhooks/')) {
    let rawBody = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      rawBody += chunk;
    });
    req.on('end', () => {
      req.rawBody = rawBody;
      next();
    });
  } else {
    next();
  }
});

// ─── Body Parsing ───────────────────────────────────────────────
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// ─── Compression ────────────────────────────────────────────────
app.use(compression());

// ─── Request Logging (structured JSON via middleware) ────────────
if (config.env !== 'test') {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info('HTTP request', {
        method: req.method,
        url: req.originalUrl,
        status: res.statusCode,
        duration: Date.now() - start,
        ip: req.ip,
        requestId: req.id,
      });
    });
    next();
  });
}

// ─── Trust Proxy (for rate limiting behind reverse proxy) ───────
app.set('trust proxy', 1);

// ─── API Routes ─────────────────────────────────────────────────

// Register Swagger UI at /api-docs
setupSwagger(app);

app.use('/api/v1', routes);

// ─── Root Endpoint ──────────────────────────────────────────────
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      name: 'Email API SaaS',
      version: '1.0.0',
      documentation: '/api/v1/health',
    },
  });
});

// ─── Error Handling ─────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

module.exports = app;
