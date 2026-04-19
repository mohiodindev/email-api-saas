/**
 * Role-Based Access Control Middleware
 * Simple role check for admin endpoints.
 *
 * Usage:
 *   router.post('/suspend', requireRole('super_admin', 'support'), handler);
 */

const { AppError } = require('../../middleware/errorHandler');

/**
 * Creates a middleware that restricts access to specified roles.
 * Must be placed AFTER adminAuth middleware (requires req.adminRole).
 *
 * @param {...string} allowedRoles - Roles that can access this endpoint
 */
const requireRole = (...allowedRoles) => {
  return (req, _res, next) => {
    if (!req.adminRole) {
      return next(new AppError('Admin authentication required.', 401, 'ADMIN_AUTH_REQUIRED'));
    }

    if (!allowedRoles.includes(req.adminRole)) {
      return next(new AppError(
        `Insufficient permissions. Required: ${allowedRoles.join(' or ')}.`,
        403,
        'ADMIN_FORBIDDEN',
      ));
    }

    next();
  };
};

module.exports = { requireRole };
