/**
 * Bounce Processing Service
 * Handles SMTP bounce classification and suppression logic
 * 
 * HARD BOUNCE: Permanent failure → Immediate suppression
 * SOFT BOUNCE: Temporary failure → Retry counter (max 3)
 */

const Redis = require('ioredis');
const suppressionRepository = require('../repositories/suppressionRepository');
const logger = require('../utils/logger');
const { redisConnection } = require('../config/redis');

// Lazy-initialised Redis client for soft-bounce counters.
// Kept separate from BullMQ connections so a close() doesn't interfere.
let redis = null;
const getRedis = () => {
  if (!redis) {
    redis = new Redis({
      host: redisConnection.host,
      port: redisConnection.port,
      password: redisConnection.password,
      lazyConnect: true,
      maxRetriesPerRequest: 3,
    });
    redis.connect().catch((err) =>
      logger.warn('Bounce-service Redis connect failed (will retry on next call)', {
        error: err.message,
      }),
    );
  }
  return redis;
};

// Hard bounce patterns - permanent failures
const HARD_BOUNCE_PATTERNS = [
  /550\s+/i,                          // Mailbox unavailable
  /551\s+/i,                          // User not local
  /552\s+/i,                          // Mailbox full (sometimes soft, but often hard)
  /553\s+/i,                          // Mailbox name not allowed
  /5\.1\.1/i,                         // Bad destination mailbox address
  /5\.1\.2/i,                         // Bad destination system address
  /5\.1\.3/i,                         // Bad destination mailbox address syntax
  /5\.1\.6/i,                         // Mailbox has moved
  /5\.1\.10/i,                        // Recipient address rejected
  /5\.7\.1/i,                         // Delivery not authorized
  /user\s+unknown/i,                  // User unknown
  /mailbox\s+not\s+found/i,          // Mailbox not found
  /invalid\s+recipient/i,            // Invalid recipient
  /no\s+such\s+user/i,               // No such user
  /recipient\s+address\s+rejected/i, // Address rejected
  /domain\s+not\s+found/i,           // Domain not found
  /address\s+does\s+not\s+exist/i,  // Address doesn't exist
  /account\s+disabled/i,              // Account disabled
  /account\s+suspended/i,            // Account suspended
];

// Soft bounce patterns - temporary failures (retry allowed)
const SOFT_BOUNCE_PATTERNS = [
  /421\s+/i,                          // Service not available
  /450\s+/i,                          // Mailbox unavailable (temp)
  /451\s+/i,                          // Local error processing
  /452\s+/i,                          // Insufficient system storage
  /4\.2\.1/i,                         // Mailbox disabled (temp)
  /4\.4\.1/i,                         // No answer from host
  /4\.4\.2/i,                         // Bad connection
  /4\.4\.7/i,                         // Message expired
  /4\.7\.1/i,                         // Delivery time expired
  /greylist/i,                        // Greylisting
  /temporarily\s+deferred/i,        // Temp deferred
  /try\s+again/i,                    // Try again
  /quota\s+exceeded/i,               // Quota exceeded (can be temp)
  /mailbox\s+full/i,                  // Mailbox full (temp)
  /insufficient\s+space/i,           // Insufficient space
  /rate\s+limit/i,                    // Rate limited
  /too\s+many\s+connections/i,      // Too many connections
];

// ─── Soft-bounce Redis configuration ─────────────────────────────
// Key format: soft_bounce:{email} → integer counter
// TTL resets on each increment so the window slides forward.
const MAX_SOFT_BOUNCE_RETRIES = parseInt(process.env.SOFT_BOUNCE_MAX_RETRIES, 10) || 5;
const SOFT_BOUNCE_TTL_SECONDS = parseInt(process.env.SOFT_BOUNCE_TTL_SECONDS, 10) || 7 * 24 * 60 * 60; // 7 days

/**
 * Classify bounce type based on SMTP response
 * @param {string} smtpResponse - SMTP error message
 * @param {string} statusCode - Optional status code
 * @returns {string} 'hard', 'soft', or 'unknown'
 */
const classifyBounce = (smtpResponse, statusCode = null) => {
  if (!smtpResponse && !statusCode) {
    return 'unknown';
  }

  const response = (smtpResponse || '').toLowerCase();
  const code = (statusCode || '').toLowerCase();
  const combined = `${code} ${response}`;

  // Check hard bounce patterns first (more severe)
  for (const pattern of HARD_BOUNCE_PATTERNS) {
    if (pattern.test(combined)) {
      return 'hard';
    }
  }

  // Check soft bounce patterns
  for (const pattern of SOFT_BOUNCE_PATTERNS) {
    if (pattern.test(combined)) {
      return 'soft';
    }
  }

  // Check first digit of status code
  if (code.startsWith('5')) {
    return 'hard';
  }
  if (code.startsWith('4')) {
    return 'soft';
  }

  return 'unknown';
};

/**
 * Process a bounce event from webhook or SMTP
 * @param {Object} params - Bounce parameters
 * @param {string} params.email - Email address that bounced
 * @param {string} params.messageId - Original message ID
 * @param {string} params.smtpResponse - SMTP error response
 * @param {string} params.statusCode - SMTP status code
 * @param {string} params.userId - User ID who sent the email
 */
const processBounce = async ({ email, messageId, smtpResponse, statusCode, userId }) => {
  const bounceType = classifyBounce(smtpResponse, statusCode);
  
  logger.info('Processing bounce event', {
    email,
    messageId,
    bounceType,
    userId,
    smtpResponse: smtpResponse?.substring(0, 200),
  });

  // HARD BOUNCE: Immediate suppression
  if (bounceType === 'hard') {
    try {
      await suppressionRepository.add({
        email: email.toLowerCase(),
        reason: 'bounce',
        source: `bounce:hard:${messageId}`,
      });
      logger.info('Hard bounce: Email suppressed', { email, messageId, userId });
      return { type: 'hard', action: 'suppressed', email };
    } catch (err) {
      logger.error('Failed to suppress hard bounce email', { email, error: err.message });
      return { type: 'hard', action: 'suppress_failed', email, error: err.message };
    }
  }

  // SOFT BOUNCE: Increment Redis counter, auto-suppress when threshold reached
  if (bounceType === 'soft') {
    try {
      const count = await incrementSoftBounce(email);
      logger.warn('Soft bounce recorded', {
        email,
        messageId,
        softBounceCount: count,
        threshold: MAX_SOFT_BOUNCE_RETRIES,
        smtpResponse: smtpResponse?.substring(0, 200),
      });

      if (count >= MAX_SOFT_BOUNCE_RETRIES) {
        await suppressionRepository.add({
          email: email.toLowerCase(),
          reason: 'bounce',
          source: `bounce:soft:threshold_${MAX_SOFT_BOUNCE_RETRIES}:${messageId}`,
        });
        // Reset the Redis counter now that the address is permanently suppressed
        await resetSoftBounce(email);
        logger.info('Soft bounce threshold reached: Email suppressed', {
          email,
          count,
          threshold: MAX_SOFT_BOUNCE_RETRIES,
          userId,
        });
        return { type: 'soft', action: 'suppressed', email, count };
      }

      return { type: 'soft', action: 'retry_allowed', email, count };
    } catch (err) {
      // Redis failure is non-fatal — allow the send to retry without
      // counter tracking rather than blocking the pipeline.
      logger.error('Soft bounce Redis tracking failed (non-fatal)', {
        email,
        error: err.message,
      });
      return { type: 'soft', action: 'retry_allowed', email, count: null };
    }
  }

  // UNKNOWN: Log for manual review, don't suppress
  logger.warn('Unknown bounce type - manual review needed', {
    email,
    messageId,
    smtpResponse: smtpResponse?.substring(0, 200),
    statusCode,
  });
  return { type: 'unknown', action: 'logged', email };
};

/**
 * Process multiple bounces from a webhook batch
 * @param {Array} bounces - Array of bounce objects
 */
const processBounceBatch = async (bounces) => {
  const results = [];
  for (const bounce of bounces) {
    const result = await processBounce(bounce);
    results.push(result);
  }
  return results;
};

// ─── Redis soft-bounce counter helpers ──────────────────────────

/**
 * Atomically increment the soft-bounce counter for an email address.
 * Returns the new counter value. Sets / resets TTL on every bump so the
 * window slides forward ("last N days" semantic).
 */
const incrementSoftBounce = async (email) => {
  const key = `soft_bounce:${email.toLowerCase()}`;
  const r = getRedis();
  const count = await r.incr(key);
  await r.expire(key, SOFT_BOUNCE_TTL_SECONDS);
  return count;
};

/**
 * Read the current soft-bounce count without modifying it.
 */
const getSoftBounceCount = async (email) => {
  const key = `soft_bounce:${email.toLowerCase()}`;
  const val = await getRedis().get(key);
  return val ? parseInt(val, 10) : 0;
};

/**
 * Reset (delete) the soft-bounce counter for an email.
 * Called after the address is promoted to the permanent suppression list.
 */
const resetSoftBounce = async (email) => {
  const key = `soft_bounce:${email.toLowerCase()}`;
  await getRedis().del(key);
};

/**
 * Check if an email should be suppressed based on bounce history.
 * Checks both the permanent suppression list AND the Redis soft-bounce
 * counter so callers get a single boolean answer.
 *
 * @param {string} email - Email to check
 * @param {number} softBounceThreshold - Max soft bounces before suppression
 * @returns {boolean}
 */
const shouldSuppress = async (email, softBounceThreshold = MAX_SOFT_BOUNCE_RETRIES) => {
  // Check permanent suppression list first (fast path)
  const existing = await suppressionRepository.isSuppressed(email);
  if (existing) {
    return true;
  }

  // Check Redis soft-bounce counter
  try {
    const count = await getSoftBounceCount(email);
    if (count >= softBounceThreshold) {
      // Promote to permanent suppression list so future checks skip Redis
      await suppressionRepository.add({
        email: email.toLowerCase(),
        reason: 'bounce',
        source: `bounce:soft:threshold_${softBounceThreshold}`,
      });
      await resetSoftBounce(email);
      return true;
    }
  } catch (err) {
    // Redis down — fall back to suppression-list-only (fail-open)
    logger.warn('shouldSuppress: Redis check failed (fail-open)', {
      email,
      error: err.message,
    });
  }

  return false;
};

module.exports = {
  classifyBounce,
  processBounce,
  processBounceBatch,
  shouldSuppress,
  incrementSoftBounce,
  getSoftBounceCount,
  resetSoftBounce,
  HARD_BOUNCE_PATTERNS,
  SOFT_BOUNCE_PATTERNS,
  MAX_SOFT_BOUNCE_RETRIES,
  SOFT_BOUNCE_TTL_SECONDS,
};
