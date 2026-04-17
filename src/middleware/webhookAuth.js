/**
 * Webhook Authentication Middleware
 * HMAC-SHA256 signature verification for incoming webhook requests.
 *
 * Expects:
 *   Header: X-Webhook-Signature — HMAC-SHA256 hex digest of the raw request body
 *   Header: X-Webhook-Timestamp — Unix timestamp (seconds) to prevent replay attacks
 *
 * The HMAC is computed over: "{timestamp}.{rawBody}"
 * The secret is read from WEBHOOK_SECRET environment variable.
 */

const crypto = require('crypto');
const logger = require('../utils/logger');
const { AppError } = require('./errorHandler');

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

// Maximum age of a webhook request (5 minutes) to prevent replay attacks
const MAX_TIMESTAMP_AGE_SECONDS = 300;

/**
 * Middleware that validates webhook HMAC signatures.
 * Rejects unsigned or tampered requests with 401.
 */
const authenticateWebhook = (req, res, next) => {
  if (!WEBHOOK_SECRET) {
    logger.warn('Webhook received but WEBHOOK_SECRET is not configured — rejecting');
    throw new AppError('Webhook authentication not configured.', 500, 'WEBHOOK_AUTH_NOT_CONFIGURED');
  }

  const signature = req.headers['x-webhook-signature'];
  const timestamp = req.headers['x-webhook-timestamp'];

  if (!signature || !timestamp) {
    logger.warn('Webhook rejected: missing signature or timestamp', {
      hasSignature: !!signature,
      hasTimestamp: !!timestamp,
      ip: req.ip,
    });
    throw new AppError('Missing webhook signature or timestamp.', 401, 'WEBHOOK_SIGNATURE_MISSING');
  }

  // Validate timestamp freshness (prevent replay attacks)
  const tsNum = parseInt(timestamp, 10);
  if (Number.isNaN(tsNum)) {
    logger.warn('Webhook rejected: invalid timestamp format', { timestamp, ip: req.ip });
    throw new AppError('Invalid webhook timestamp.', 401, 'WEBHOOK_TIMESTAMP_INVALID');
  }

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - tsNum) > MAX_TIMESTAMP_AGE_SECONDS) {
    logger.warn('Webhook rejected: timestamp too old', {
      timestamp: tsNum,
      now,
      diff: Math.abs(now - tsNum),
      ip: req.ip,
    });
    throw new AppError('Webhook timestamp expired.', 401, 'WEBHOOK_TIMESTAMP_EXPIRED');
  }

  // Compute expected signature
  // The signed payload is "{timestamp}.{rawBody}" — same pattern as Stripe webhooks
  // TASK 5: Use rawBody captured before express.json() parsing
  const rawBody = req.rawBody || JSON.stringify(req.body);
  if (!rawBody) {
    logger.error('Webhook rejected: No raw body available for signature verification', {
      ip: req.ip,
      path: req.path,
    });
    throw new AppError('Request body missing.', 400, 'WEBHOOK_BODY_MISSING');
  }
  const signedPayload = `${timestamp}.${rawBody}`;
  const expectedSignature = crypto
    .createHmac('sha256', WEBHOOK_SECRET)
    .update(signedPayload)
    .digest('hex');

  // Constant-time comparison to prevent timing attacks
  const signatureBuffer = Buffer.from(signature, 'hex');
  const expectedBuffer = Buffer.from(expectedSignature, 'hex');

  if (signatureBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
    logger.warn('Webhook rejected: invalid signature', {
      ip: req.ip,
      signaturePrefix: signature.substring(0, 8) + '...',
    });
    throw new AppError('Invalid webhook signature.', 401, 'WEBHOOK_SIGNATURE_INVALID');
  }

  logger.debug('Webhook signature verified', { ip: req.ip, timestamp: tsNum });
  next();
};

module.exports = { authenticateWebhook };
