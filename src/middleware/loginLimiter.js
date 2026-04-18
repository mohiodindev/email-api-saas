/**
 * Login Rate Limiter
 * Brute-force protection: limits login attempts per IP and per email.
 * Uses express-rate-limit with separate limiters for IP and email-based throttling.
 */

const rateLimit = require('express-rate-limit');

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Per-IP login limiter
 * Production: 10 attempts per 15 minutes
 * Development: 100 attempts per 15 minutes
 */
const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isProduction ? 10 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => !isProduction && process.env.DISABLE_RATE_LIMIT === 'true',
  // Default keyGenerator uses req.ip which is the correct behavior
  message: {
    success: false,
    error: {
      code: 'LOGIN_RATE_LIMITED',
      message: 'Too many login attempts from this IP. Please try again after 15 minutes.',
    },
  },
});

/**
 * Per-email login limiter
 * Production: 5 attempts per 15 minutes
 * Development: 50 attempts per 15 minutes
 * Prevents credential stuffing against a specific account
 */
const loginEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isProduction ? 5 : 50,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => !isProduction && process.env.DISABLE_RATE_LIMIT === 'true',
  // Keys on email address; falls back to IP only when email is missing.
  // Suppress IPv6 validation since email is the primary key.
  validate: { keyGeneratorIpFallback: false },
  keyGenerator: (req) => {
    const email = req.body?.email;
    return email ? email.toLowerCase().trim() : req.ip;
  },
  message: {
    success: false,
    error: {
      code: 'LOGIN_RATE_LIMITED',
      message: 'Too many login attempts for this account. Please try again after 15 minutes.',
    },
  },
});

module.exports = { loginIpLimiter, loginEmailLimiter };
