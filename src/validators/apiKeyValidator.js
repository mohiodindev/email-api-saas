/**
 * API Key validators
 * Input validation for API key endpoints
 */

const { AppError } = require('../middleware/errorHandler');

// UUID v4 format
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const validateCreateApiKey = (req, res, next) => {
  const errors = [];
  const { domainId, keyName, expiresAt } = req.body;

  if (!domainId || typeof domainId !== 'string') {
    errors.push({ field: 'domainId', message: 'Domain ID is required.' });
  } else if (!UUID_REGEX.test(domainId)) {
    errors.push({ field: 'domainId', message: 'Domain ID must be a valid UUID.' });
  }

  if (!keyName || typeof keyName !== 'string') {
    errors.push({ field: 'keyName', message: 'API key name is required.' });
  } else {
    const trimmed = keyName.trim();
    if (trimmed.length < 1 || trimmed.length > 255) {
      errors.push({ field: 'keyName', message: 'API key name must be between 1 and 255 characters.' });
    }
  }

  if (expiresAt !== undefined && expiresAt !== null) {
    const date = new Date(expiresAt);
    if (isNaN(date.getTime())) {
      errors.push({ field: 'expiresAt', message: 'Expiration date must be a valid ISO 8601 date.' });
    }
  }

  if (errors.length > 0) {
    throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);
  }

  // Sanitize
  req.body.keyName = keyName.trim();
  next();
};

const validateKeyId = (req, res, next) => {
  const { keyId } = req.params;

  if (!keyId || !UUID_REGEX.test(keyId)) {
    throw new AppError('A valid API key ID is required.', 400, 'VALIDATION_ERROR');
  }

  next();
};

module.exports = {
  validateCreateApiKey,
  validateKeyId,
};
