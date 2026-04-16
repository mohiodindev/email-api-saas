/**
 * Crypto utilities
 * Handles token generation for email verification and password reset
 */

const crypto = require('crypto');

/**
 * Generate a random hex token
 */
const generateToken = (bytes = 32) => {
  return crypto.randomBytes(bytes).toString('hex');
};

/**
 * Hash a token using SHA-256 (for storing verification/reset tokens)
 */
const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

module.exports = {
  generateToken,
  hashToken,
};
