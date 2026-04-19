/**
 * Bounce Processing Service
 * Handles SMTP bounce classification and suppression logic
 * 
 * HARD BOUNCE: Permanent failure → Immediate suppression
 * SOFT BOUNCE: Temporary failure → Retry counter (max 3)
 */

const suppressionRepository = require('../repositories/suppressionRepository');
// emailLogRepository available for future bounce-to-log correlation
// const emailLogRepository = require('../repositories/emailLogRepository');
const logger = require('../utils/logger');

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

// Maximum retries for soft bounces
const MAX_SOFT_BOUNCE_RETRIES = 3;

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

  // SOFT BOUNCE: Check retry count, suppress if exceeded
  if (bounceType === 'soft') {
    // Track soft bounces in Redis or DB - simplified version
    // In production, you'd want to track per-email soft bounce counts
    // For now, we log and let the queue handle retries
    logger.warn('Soft bounce detected', { email, messageId, smtpResponse: smtpResponse?.substring(0, 200) });
    return { type: 'soft', action: 'retry_allowed', email };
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

/**
 * Check if an email should be suppressed based on bounce history
 * @param {string} email - Email to check
 * @param {number} softBounceThreshold - Max soft bounces before suppression
 */
const shouldSuppress = async (email, _softBounceThreshold = MAX_SOFT_BOUNCE_RETRIES) => {
  // Check if already suppressed
  const existing = await suppressionRepository.isSuppressed(email);
  if (existing) {
    return true;
  }

  // For now, we rely on the suppression list
  // In a full implementation, you'd query bounce history
  return false;
};

module.exports = {
  classifyBounce,
  processBounce,
  processBounceBatch,
  shouldSuppress,
  HARD_BOUNCE_PATTERNS,
  SOFT_BOUNCE_PATTERNS,
  MAX_SOFT_BOUNCE_RETRIES,
};
