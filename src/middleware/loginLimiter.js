/**
 * Login Rate Limiter
 * Brute-force protection: limits login attempts per IP and per email.
 * Uses express-rate-limit with separate limiters for IP and email-based throttling.
 */

const rateLimit = require('express-rate-limit');

/**
 * Per-IP login limiter: 10 attempts per 15 minutes
 */
const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
  message: {
    success: false,
    error: {
      code: 'LOGIN_RATE_LIMITED',
      message: 'Too many login attempts from this IP. Please try again after 15 minutes.',
    },
  },
});

/**
 * Per-email login limiter: 5 attempts per 15 minutes
 * Prevents credential stuffing against a specific account
 */
const loginEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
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
