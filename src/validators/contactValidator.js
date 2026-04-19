/**
 * Contact Validators
 */

const { AppError } = require('../middleware/errorHandler');
const { UUID_REGEX } = require('./common');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateCreateContact = (req, _res, next) => {
  const { email } = req.body;
  if (!email || !EMAIL_REGEX.test(email)) {
    return next(new AppError('A valid email is required.', 400, 'INVALID_EMAIL'));
  }
  if (req.body.tags && !Array.isArray(req.body.tags)) {
    return next(new AppError('Tags must be an array.', 400, 'INVALID_TAGS'));
  }
  if (req.body.metadata && typeof req.body.metadata !== 'object') {
    return next(new AppError('Metadata must be an object.', 400, 'INVALID_METADATA'));
  }
  next();
};

const validateUpdateContact = (req, _res, next) => {
  if (req.body.email && !EMAIL_REGEX.test(req.body.email)) {
    return next(new AppError('A valid email is required.', 400, 'INVALID_EMAIL'));
  }
  if (req.body.tags !== undefined && !Array.isArray(req.body.tags)) {
    return next(new AppError('Tags must be an array.', 400, 'INVALID_TAGS'));
  }
  if (req.body.metadata !== undefined && typeof req.body.metadata !== 'object') {
    return next(new AppError('Metadata must be an object.', 400, 'INVALID_METADATA'));
  }
  next();
};

const validateContactId = (req, _res, next) => {
  if (!UUID_REGEX.test(req.params.id)) {
    return next(new AppError('Invalid contact ID.', 400, 'INVALID_ID'));
  }
  next();
};

const validateListId = (req, _res, next) => {
  const id = req.params.id || req.params.listId;
  if (!UUID_REGEX.test(id)) {
    return next(new AppError('Invalid list ID.', 400, 'INVALID_ID'));
  }
  next();
};

const validateCreateList = (req, _res, next) => {
  if (!req.body.name || !req.body.name.trim()) {
    return next(new AppError('List name is required.', 400, 'LIST_NAME_REQUIRED'));
  }
  if (req.body.name.length > 255) {
    return next(new AppError('List name must be 255 characters or less.', 400, 'LIST_NAME_TOO_LONG'));
  }
  next();
};

const validateAddToList = (req, _res, next) => {
  if (!req.body.contact_id || !UUID_REGEX.test(req.body.contact_id)) {
    return next(new AppError('A valid contact_id is required.', 400, 'INVALID_CONTACT_ID'));
  }
  next();
};

const validateImportCsv = (req, _res, next) => {
  if (!req.body.csv || typeof req.body.csv !== 'string') {
    return next(new AppError('CSV data is required as a string in the "csv" field.', 400, 'CSV_REQUIRED'));
  }
  if (req.body.list_id && !UUID_REGEX.test(req.body.list_id)) {
    return next(new AppError('Invalid list_id.', 400, 'INVALID_LIST_ID'));
  }
  if (req.body.tags && !Array.isArray(req.body.tags)) {
    return next(new AppError('Tags must be an array.', 400, 'INVALID_TAGS'));
  }
  next();
};

module.exports = {
  validateCreateContact,
  validateUpdateContact,
  validateContactId,
  validateListId,
  validateCreateList,
  validateAddToList,
  validateImportCsv,
};
