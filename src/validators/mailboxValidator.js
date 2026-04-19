/**
 * Mailbox validators
 */

const { AppError } = require('../middleware/errorHandler');
const { UUID_REGEX } = require('./common');

const LOCAL_PART_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/;
const VALID_FOLDERS = ['inbox', 'sent', 'drafts', 'trash', 'spam'];

const validateNonNegativeInt = (value, field, errors, { max } = {}) => {
  const n = parseInt(value, 10);
  if (Number.isNaN(n) || n < 0 || (max && n > max)) {
    errors.push({ field, message: `"${field}" must be a non-negative integer${max ? ` ≤ ${max}` : ''} (0 = unlimited).` });
    return null;
  }
  return n;
};

const validateCreateMailbox = (req, res, next) => {
  const errors = [];
  const {
    domainId, localPart, password, displayName, quotaMb,
    dailySendLimit, monthlySendLimit,
  } = req.body;

  if (!domainId || !UUID_REGEX.test(domainId)) {
    errors.push({ field: 'domainId', message: '"domainId" must be a valid UUID.' });
  }
  if (!localPart || typeof localPart !== 'string' || !LOCAL_PART_REGEX.test(localPart)) {
    errors.push({ field: 'localPart', message: '"localPart" must be a valid email local part.' });
  }
  if (!password || typeof password !== 'string' || password.length < 10) {
    errors.push({ field: 'password', message: '"password" must be at least 10 characters.' });
  }
  if (password && password.length > 256) {
    errors.push({ field: 'password', message: '"password" must be ≤ 256 characters.' });
  }
  if (displayName !== undefined && (typeof displayName !== 'string' || displayName.length > 255)) {
    errors.push({ field: 'displayName', message: '"displayName" must be a string ≤ 255 chars.' });
  }
  if (quotaMb !== undefined) {
    const n = parseInt(quotaMb, 10);
    if (Number.isNaN(n) || n < 1 || n > 102400) {
      errors.push({ field: 'quotaMb', message: '"quotaMb" must be between 1 and 102400.' });
    } else {
      req.body.quotaMb = n;
    }
  }
  if (dailySendLimit !== undefined) {
    const n = validateNonNegativeInt(dailySendLimit, 'dailySendLimit', errors, { max: 1000000 });
    if (n !== null) {req.body.dailySendLimit = n;}
  }
  if (monthlySendLimit !== undefined) {
    const n = validateNonNegativeInt(monthlySendLimit, 'monthlySendLimit', errors, { max: 10000000 });
    if (n !== null) {req.body.monthlySendLimit = n;}
  }

  if (errors.length) {throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);}
  next();
};

/**
 * PATCH /mailboxes/:id/limits — at least one of the two must be present.
 */
const validateUpdateLimits = (req, res, next) => {
  const errors = [];
  const { dailySendLimit, monthlySendLimit } = req.body;
  if (dailySendLimit === undefined && monthlySendLimit === undefined) {
    throw new AppError(
      'At least one of "dailySendLimit" or "monthlySendLimit" is required.',
      400,
      'VALIDATION_ERROR',
    );
  }
  if (dailySendLimit !== undefined) {
    const n = validateNonNegativeInt(dailySendLimit, 'dailySendLimit', errors, { max: 1000000 });
    if (n !== null) {req.body.dailySendLimit = n;}
  }
  if (monthlySendLimit !== undefined) {
    const n = validateNonNegativeInt(monthlySendLimit, 'monthlySendLimit', errors, { max: 10000000 });
    if (n !== null) {req.body.monthlySendLimit = n;}
  }
  if (errors.length) {throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);}
  next();
};

const validateMailboxId = (req, res, next) => {
  if (!UUID_REGEX.test(req.params.id || '')) {
    throw new AppError('A valid mailbox ID is required.', 400, 'VALIDATION_ERROR');
  }
  next();
};

const validateUpdatePassword = (req, res, next) => {
  const { password } = req.body;
  if (!password || typeof password !== 'string' || password.length < 10 || password.length > 256) {
    throw new AppError('"password" must be 10–256 characters.', 400, 'VALIDATION_ERROR');
  }
  next();
};

const validateMessageListQuery = (req, res, next) => {
  const errors = [];
  const { folder, limit, offset } = req.query;
  if (folder !== undefined && !VALID_FOLDERS.includes(folder)) {
    errors.push({ field: 'folder', message: `"folder" must be one of: ${VALID_FOLDERS.join(', ')}.` });
  }
  if (limit !== undefined) {
    const n = parseInt(limit, 10);
    if (Number.isNaN(n) || n < 1 || n > 100) {
      errors.push({ field: 'limit', message: '"limit" must be between 1 and 100.' });
    }
  }
  if (offset !== undefined) {
    const n = parseInt(offset, 10);
    if (Number.isNaN(n) || n < 0) {
      errors.push({ field: 'offset', message: '"offset" must be ≥ 0.' });
    }
  }
  if (errors.length) {throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);}
  next();
};

const validateMoveMessage = (req, res, next) => {
  const { folder } = req.body;
  if (!VALID_FOLDERS.includes(folder)) {
    throw new AppError(
      `"folder" must be one of: ${VALID_FOLDERS.join(', ')}.`,
      400,
      'VALIDATION_ERROR',
    );
  }
  next();
};

module.exports = {
  validateCreateMailbox,
  validateMailboxId,
  validateUpdatePassword,
  validateUpdateLimits,
  validateMessageListQuery,
  validateMoveMessage,
  VALID_FOLDERS,
};
