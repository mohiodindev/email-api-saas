/**
 * Analytics Validator
 * Request validation for analytics endpoints
 */

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters.',
        errors,
      },
    });
  }

  next();
};

const validateHourlyDate = (req, res, next) => {
  const { date } = req.query;

  if (!date) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Date is required.',
        errors: [{ field: 'date', message: 'Date query parameter is required (YYYY-MM-DD).' }],
      },
    });
  }

  if (!ISO_DATE_REGEX.test(date)) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid date format.',
        errors: [{ field: 'date', message: 'Date must be in YYYY-MM-DD format.' }],
      },
    });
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
    const validStatuses = ['delivered', 'bounced', 'failed'];
    if (!validStatuses.includes(status)) {
      errors.push({ field: 'status', message: `Status must be one of: ${validStatuses.join(', ')}.` });
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid webhook payload.',
        errors,
      },
    });
  }

  next();
};

module.exports = {
  validateDateRange,
  validateHourlyDate,
  validateWebhook,
};
