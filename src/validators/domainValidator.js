/**
 * Domain validators
 * Input validation for domain endpoints
 */

const { AppError } = require('../middleware/errorHandler');

// Validates domain name format (e.g., example.com, sub.example.co.uk)
const DOMAIN_REGEX = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

// UUID v4 format
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const validateAddDomain = (req, res, next) => {
  const { domainName } = req.body;

  if (!domainName || typeof domainName !== 'string') {
    throw new AppError('Domain name is required.', 400, 'VALIDATION_ERROR');
  }

  const trimmed = domainName.trim().toLowerCase();

  if (!DOMAIN_REGEX.test(trimmed)) {
    throw new AppError(
      'Please provide a valid domain name (e.g., example.com).',
      400,
      'VALIDATION_ERROR',
    );
  }

  // Prevent adding common email providers
  const blockedDomains = [
    'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
    'aol.com', 'icloud.com', 'mail.com', 'protonmail.com',
  ];

  if (blockedDomains.includes(trimmed)) {
    throw new AppError(
      'Public email provider domains cannot be added. Please use your own domain.',
      400,
      'BLOCKED_DOMAIN',
    );
  }

  req.body.domainName = trimmed;
  next();
};

const validateDomainId = (req, res, next) => {
  const { domainId } = req.params;

  if (!domainId || !UUID_REGEX.test(domainId)) {
    throw new AppError('A valid domain ID is required.', 400, 'VALIDATION_ERROR');
  }

  next();
};

module.exports = {
  validateAddDomain,
  validateDomainId,
};
