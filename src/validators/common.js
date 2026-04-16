/**
 * Shared validation utilities
 * Common patterns and helpers used across validators
 */

// RFC 5322 compliant email regex (stricter than the simple version)
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

// UUID v4 format
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ISO date format (YYYY-MM-DD)
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// SMTP header injection characters
const HEADER_INJECTION_REGEX = /[\r\n]/;

/**
 * Check a string for SMTP header injection characters (\r or \n).
 * Returns true if the string is SAFE (no injection characters found).
 */
const isSafeForSmtpHeader = (str) => {
  if (!str || typeof str !== 'string') {
    return true;
  }
  return !HEADER_INJECTION_REGEX.test(str);
};

module.exports = {
  EMAIL_REGEX,
  UUID_REGEX,
  ISO_DATE_REGEX,
  HEADER_INJECTION_REGEX,
  isSafeForSmtpHeader,
};
