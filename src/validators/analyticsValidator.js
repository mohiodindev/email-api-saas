/**
 * Analytics Validator
 * Request validation for analytics endpoints
 */

const { AppError } = require('../middleware/errorHandler');
const { ISO_DATE_REGEX, UUID_REGEX } = require('./common');

const validateDateRange = (req, res, next) => {
  const errors = [];
  const { startDate, endDate } = req.query;

  if (startDate && !ISO_DATE_REGEX.test(startDate)) {
    errors.push({ field: 'startDate', message: 'Start date must be in YYYY-MM-DD format.' });
  }

  if (endDate && !ISO_DATE_REGEX.test(endDate)) {
    errors.push({ field: 'endDate', message: 'End date must be in YYYY-MM-DD format.' });
  }

  if (startDate && endDate && startDate > endDate) {
    errors.push({ field: 'endDate', message: 'End date must be after start date.' });
  }

  if (req.query.domainId && !UUID_REGEX.test(req.query.domainId)) {
    errors.push({ field: 'domainId', message: 'Domain ID must be a valid UUID.' });
  }

  if (req.query.days) {
    const days = parseInt(req.query.days, 10);
    if (isNaN(days) || days < 1 || days > 365) {
      errors.push({ field: 'days', message: 'Days must be a number between 1 and 365.' });
    }
  }

  if (errors.length > 0) {
    throw new AppError('Invalid query parameters.', 400, 'VALIDATION_ERROR', errors);
  }

  next();
};

const validateHourlyDate = (req, res, next) => {
  const { date } = req.query;

  if (!date) {
    throw new AppError('Date is required.', 400, 'VALIDATION_ERROR', [
      { field: 'date', message: 'Date query parameter is required (YYYY-MM-DD).' },
    ]);
  }

  if (!ISO_DATE_REGEX.test(date)) {
    throw new AppError('Invalid date format.', 400, 'VALIDATION_ERROR', [
      { field: 'date', message: 'Date must be in YYYY-MM-DD format.' },
    ]);
  }

  next();
};

const validateWebhook = (req, res, next) => {
  const errors = [];
  const { messageId, status } = req.body;

  if (!messageId || typeof messageId !== 'string') {
    errors.push({ field: 'messageId', message: 'Message ID is required.' });
  }

  if (!status || typeof status !== 'string') {
    errors.push({ field: 'status', message: 'Status is required.' });
  } else {
    const validStatuses = ['delivered', 'bounced', 'failed', 'complained'];
    if (!validStatuses.includes(status)) {
      errors.push({ field: 'status', message: `Status must be one of: ${validStatuses.join(', ')}.` });
    }
  }

  if (errors.length > 0) {
    throw new AppError('Invalid webhook payload.', 400, 'VALIDATION_ERROR', errors);
  }

  next();
};

module.exports = {
  validateDateRange,
  validateHourlyDate,
  validateWebhook,
};
