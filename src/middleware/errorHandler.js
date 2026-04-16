/**
 * Global error handling middleware
 * Catches all unhandled errors and returns consistent error responses
 */

const config = require('../config');

class AppError extends Error {
  constructor(message, statusCode, errorCode, data) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.data = data || null;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const errorHandler = (err, req, res, _next) => {
  const statusCode = err.statusCode || 500;
  const errorCode = err.errorCode || 'INTERNAL_ERROR';

  const response = {
    success: false,
    error: {
      code: errorCode,
      message: err.isOperational ? err.message : 'An unexpected error occurred',
    },
  };

  // Merge extra data into error response (e.g. retry_after for rate limiting)
  if (err.data && typeof err.data === 'object') {
    Object.assign(response.error, err.data);
  }

  if (config.env === 'development') {
    response.error.stack = err.stack;
  }

  console.error(`[ERROR] ${statusCode} - ${err.message} - ${req.originalUrl} - ${req.method} - ${req.ip}`);

  res.status(statusCode).json(response);
};

module.exports = { AppError, errorHandler };
