/**
 * Request ID Middleware
 * Assigns a unique ID to every incoming request for log correlation.
 * Uses the X-Request-ID header if provided by the client/load balancer,
 * otherwise generates a new UUID v4.
 */

const crypto = require('crypto');

const requestId = (req, res, next) => {
  const id = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = id;
  res.setHeader('X-Request-ID', id);
  next();
};

module.exports = requestId;
