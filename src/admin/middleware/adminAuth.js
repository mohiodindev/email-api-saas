/**
 * Admin Authentication Middleware — Dual Auth
 *
 * Accepts EITHER:
 *   1. X-Admin-Secret header (legacy mode → super_admin role)
 *   2. Authorization: Bearer <JWT> (new mode → role from token)
 *
 * Sets on req:
 *   - req.adminIp       — source IP
 *   - req.adminRole     — 'super_admin' | 'support' | 'viewer'
 *   - req.adminUserId   — UUID (JWT mode) or null (secret mode)
 *   - req.authMethod    — 'secret' | 'jwt'
 */

const jwt = require('jsonwebtoken');
const config = require('../../config');
const tokenBlacklist = require('../../services/tokenBlacklist.service');
const { AppError } = require('../../middleware/errorHandler');
const logger = require('../../utils/logger');

const adminAuth = async (req, _res, next) => {
  req.adminIp = req.ip || req.connection?.remoteAddress || 'unknown';

  // ── Strategy 1: Legacy X-Admin-Secret ──────────────────────
  const secret = req.headers['x-admin-secret'];
  if (secret) {
    const ADMIN_SECRET = config.admin?.secret || process.env.ADMIN_SECRET;

    if (!ADMIN_SECRET || ADMIN_SECRET.length < 32) {
      logger.error('Admin secret auth attempted but ADMIN_SECRET not configured');
      return next(new AppError('Admin access is not configured.', 503, 'ADMIN_NOT_CONFIGURED'));
    }

    if (secret === ADMIN_SECRET) {
      req.adminRole = 'super_admin';
      req.adminUserId = null;
      req.authMethod = 'secret';
      return next();
    }

    logger.warn('Admin access denied: invalid secret', { ip: req.adminIp });
    return next(new AppError('Invalid admin credentials.', 401, 'ADMIN_AUTH_FAILED'));
  }

  // ── Strategy 2: Admin JWT (Bearer token) ───────────────────
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const jwtSecret = config.admin?.jwtSecret;

    if (!jwtSecret) {
      logger.error('Admin JWT auth attempted but ADMIN_JWT_SECRET not configured');
      return next(new AppError('Admin JWT not configured.', 503, 'ADMIN_NOT_CONFIGURED'));
    }

    try {
      const decoded = jwt.verify(token, jwtSecret);

      // Verify token type
      if (decoded.type !== 'admin') {
        return next(new AppError('Invalid token type.', 401, 'ADMIN_AUTH_FAILED'));
      }

      // Check blacklist
      if (decoded.jti && await tokenBlacklist.isBlacklisted(decoded.jti)) {
        return next(new AppError('Token has been revoked.', 401, 'ADMIN_TOKEN_REVOKED'));
      }

      req.adminRole = decoded.role;
      req.adminUserId = decoded.id;
      req.adminEmail = decoded.email;
      req.authMethod = 'jwt';
      req.adminJti = decoded.jti;
      req.adminTokenExp = decoded.exp;
      return next();
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return next(new AppError('Admin token expired.', 401, 'ADMIN_TOKEN_EXPIRED'));
      }
      logger.warn('Admin JWT verification failed', { ip: req.adminIp, error: err.message });
      return next(new AppError('Invalid admin token.', 401, 'ADMIN_AUTH_FAILED'));
    }
  }

  // ── No auth provided ──────────────────────────────────────
  logger.warn('Admin access denied: no credentials provided', { ip: req.adminIp });
  return next(new AppError('Admin authentication required.', 401, 'ADMIN_AUTH_REQUIRED'));
};

module.exports = { adminAuth };
