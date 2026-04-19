/**
 * SMTP Error Classification Engine
 * Classifies SMTP errors for proper retry/fail decisions
 * 
 * 4xx → Retry (temporary)
 * 5xx → Fail (permanent) + suppress if mailbox issue
 * Timeout → Retry with backoff
 * Auth errors → Immediate stop, flag API key
 */

const logger = require('./logger');

// Classification categories
const ERROR_CATEGORIES = {
  TEMPORARY: 'temporary',    // 4xx - Retry allowed
  PERMANENT: 'permanent',    // 5xx - Fail, some cases suppress
  AUTH: 'auth',              // Authentication failure
  RATE_LIMIT: 'rate_limit',  // Rate limited - retry with backoff
  TIMEOUT: 'timeout',        // Connection timeout - retry
  NETWORK: 'network',        // Network issue - retry
  SUPPRESS: 'suppress',      // Permanent + suppress email
};

// Patterns for classification
const PATTERNS = {
  // Permanent failures (5xx class) - should NOT retry
  PERMANENT: [
    /^5\d{2}\s+/,
    /mailbox\s+not\s+found/i,
    /user\s+unknown/i,
    /invalid\s+recipient/i,
    /recipient\s+address\s+rejected/i,
    /domain\s+not\s+found/i,
    /address\s+does\s+not\s+exist/i,
    /no\s+such\s+user/i,
    /account\s+(disabled|suspended|deleted)/i,
    /5\.1\.1/i,  // Bad destination address
    /5\.1\.3/i,  // Bad address syntax
    /5\.7\.1/i,  // Delivery not authorized
  ],

  // Should suppress email address (hard bounces)
  SUPPRESS: [
    /550\s+/i,
    /551\s+/i,
    /5\.1\.1/i,
    /5\.1\.6/i,
    /mailbox\s+not\s+found/i,
    /user\s+unknown/i,
    /invalid\s+recipient/i,
    /recipient\s+address\s+rejected/i,
    /no\s+such\s+user/i,
    /address\s+does\s+not\s+exist/i,
    /account\s+(disabled|suspended)/i,
  ],

  // Temporary failures (4xx class) - can retry
  TEMPORARY: [
    /^4\d{2}\s+/,
    /421\s+/i,
    /450\s+/i,
    /451\s+/i,
    /452\s+/i,
    /greylist/i,
    /temporarily\s+deferred/i,
    /try\s+again/i,
    /4\.4\.\d/i,
    /4\.7\.\d/i,
    /mailbox\s+full/i,
    /quota\s+exceeded/i,
    /insufficient\s+space/i,
  ],

  // Rate limiting - special backoff handling
  RATE_LIMIT: [
    /rate\s+limit/i,
    /too\s+many\s+connections/i,
    /throttled/i,
    /4\.7\.\d+/i,
    /try\s+again\s+later/i,
  ],

  // Authentication failures - flag the API key/SMTP credentials
  AUTH: [
    /authentication\s+failed/i,
    /auth\s+required/i,
    /535\s+/i,
    /invalid\s+credentials/i,
    /login\s+failed/i,
    /password\s+failed/i,
  ],

  // Timeout patterns
  TIMEOUT: [
    /timeout/i,
    /connection\s+timed\s+out/i,
    /socket\s+timeout/i,
    /ETIMEDOUT/i,
    /ENOTFOUND/i,
    /ECONNREFUSED/i,
    /ECONNRESET/i,
  ],
};

/**
 * Match error against pattern list
 */
const matchesPattern = (errorMessage, patterns) => {
  if (!errorMessage) {return false;}
  const msg = errorMessage.toLowerCase();
  return patterns.some((pattern) => pattern.test(msg));
};

/**
 * Classify an SMTP error
 * @param {Error} error - SMTP error object
 * @returns {Object} Classification result
 */
const classifySmtpError = (error) => {
  const message = error?.message || error?.response || '';
  const code = error?.responseCode || error?.code || '';
  const combined = `${code} ${message}`;

  // Check categories in priority order
  if (matchesPattern(combined, PATTERNS.AUTH)) {
    return {
      category: ERROR_CATEGORIES.AUTH,
      shouldRetry: false,
      shouldSuppress: false,
      shouldFlagKey: true,
      retryDelay: null,
      reason: 'Authentication failed - check SMTP credentials',
    };
  }

  if (matchesPattern(combined, PATTERNS.SUPPRESS)) {
    return {
      category: ERROR_CATEGORIES.SUPPRESS,
      shouldRetry: false,
      shouldSuppress: true,
      shouldFlagKey: false,
      retryDelay: null,
      reason: 'Permanent failure - recipient address invalid',
    };
  }

  if (matchesPattern(combined, PATTERNS.RATE_LIMIT)) {
    return {
      category: ERROR_CATEGORIES.RATE_LIMIT,
      shouldRetry: true,
      shouldSuppress: false,
      shouldFlagKey: false,
      retryDelay: 60000, // 1 minute backoff
      reason: 'Rate limited - retry with backoff',
    };
  }

  if (matchesPattern(combined, PATTERNS.TIMEOUT)) {
    return {
      category: ERROR_CATEGORIES.TIMEOUT,
      shouldRetry: true,
      shouldSuppress: false,
      shouldFlagKey: false,
      retryDelay: 30000, // 30 second backoff
      reason: 'Connection timeout - retry with backoff',
    };
  }

  if (matchesPattern(combined, PATTERNS.TEMPORARY)) {
    return {
      category: ERROR_CATEGORIES.TEMPORARY,
      shouldRetry: true,
      shouldSuppress: false,
      shouldFlagKey: false,
      retryDelay: 5000, // 5 second backoff
      reason: 'Temporary failure - retry allowed',
    };
  }

  if (matchesPattern(combined, PATTERNS.PERMANENT)) {
    return {
      category: ERROR_CATEGORIES.PERMANENT,
      shouldRetry: false,
      shouldSuppress: false,
      shouldFlagKey: false,
      retryDelay: null,
      reason: 'Permanent failure - do not retry',
    };
  }

  // Default: Unknown error, allow retry (fail-safe)
  logger.warn('Unknown SMTP error - defaulting to retry', { error: message });
  return {
    category: ERROR_CATEGORIES.NETWORK,
    shouldRetry: true,
    shouldSuppress: false,
    shouldFlagKey: false,
    retryDelay: 10000,
    reason: 'Unknown error - cautious retry',
  };
};

/**
 * Get retry strategy based on attempt count
 * @param {number} attempt - Current attempt number (0-indexed)
 * @returns {Object} Retry configuration
 */
const getRetryStrategy = (attempt) => {
  const maxRetries = 3;
  const baseDelay = 5000; // 5 seconds
  const exponentialBackoff = Math.pow(2, attempt) * baseDelay;
  const maxDelay = 60000; // 1 minute cap

  return {
    shouldRetry: attempt < maxRetries,
    delay: Math.min(exponentialBackoff, maxDelay),
    maxRetries,
    attempt: attempt + 1,
  };
};

module.exports = {
  classifySmtpError,
  getRetryStrategy,
  ERROR_CATEGORIES,
  PATTERNS,
};
