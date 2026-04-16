/**
 * Authentication middleware
 * Protects routes that require a valid JWT token
 */

const { verifyToken } = require('../utils/jwt');
const { AppError } = require('./errorHandler');

const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please provide a valid token.', 401, 'AUTH_REQUIRED');
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    throw new AppError('Authentication required. Please provide a valid token.', 401, 'AUTH_REQUIRED');
  }

  try {
    const decoded = verifyToken(token);

    if (decoded.type === 'refresh') {
      throw new AppError('Access token required. Refresh tokens cannot be used for authentication.', 401, 'INVALID_TOKEN_TYPE');
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
    };

    next();
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }

    if (err.name === 'TokenExpiredError') {
      throw new AppError('Token has expired. Please login again.', 401, 'TOKEN_EXPIRED');
    }

    if (err.name === 'JsonWebTokenError') {
      throw new AppError('Invalid token. Please login again.', 401, 'INVALID_TOKEN');
    }

    throw new AppError('Authentication failed.', 401, 'AUTH_FAILED');
  }
};

module.exports = { authenticate };
