/**
 * Webhook validators
 */

const { AppError } = require('../middleware/errorHandler');
const { UUID_REGEX } = require('./common');
const { ALLOWED_EVENTS } = require('../services/webhookDispatcher.service');

const VALID_STATUSES = ['pending', 'delivered', 'failed', 'dead_letter'];
const MAX_URL_LEN = 2048;

const validateCreateWebhook = (req, res, next) => {
  const errors = [];
  const { url, events, description } = req.body;

  if (!url || typeof url !== 'string') {
    errors.push({ field: 'url', message: '"url" is required.' });
  } else if (url.length > MAX_URL_LEN) {
    errors.push({ field: 'url', message: `"url" must be ${MAX_URL_LEN} characters or fewer.` });
  } else if (!/^https?:\/\//i.test(url.trim())) {
    errors.push({ field: 'url', message: '"url" must start with http:// or https://.' });
  }

  if (events !== undefined) {
    if (!Array.isArray(events)) {
      errors.push({ field: 'events', message: '"events" must be an array.' });
    } else {
      const bad = events.filter((e) => !ALLOWED_EVENTS.includes(e));
      if (bad.length) {
        errors.push({
          field: 'events',
          message: `Unknown events: ${bad.join(', ')}. Allowed: ${ALLOWED_EVENTS.join(', ')}.`,
        });
      }
    }
  }

  if (description !== undefined && (typeof description !== 'string' || description.length > 500)) {
    errors.push({ field: 'description', message: '"description" must be a string ≤ 500 chars.' });
  }

  if (errors.length) {throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);}
  if (url) {req.body.url = url.trim();}
  next();
};

const validateUpdateWebhook = (req, res, next) => {
  const errors = [];
  const { url, events, isActive, description } = req.body;

  if (url !== undefined) {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
      errors.push({ field: 'url', message: '"url" must be a valid http(s) URL.' });
    } else if (url.length > MAX_URL_LEN) {
      errors.push({ field: 'url', message: `"url" must be ${MAX_URL_LEN} characters or fewer.` });
    }
  }

  if (events !== undefined) {
    if (!Array.isArray(events)) {
      errors.push({ field: 'events', message: '"events" must be an array.' });
    } else {
      const bad = events.filter((e) => !ALLOWED_EVENTS.includes(e));
      if (bad.length) {
        errors.push({
          field: 'events',
          message: `Unknown events: ${bad.join(', ')}.`,
        });
      }
    }
  }

  if (isActive !== undefined && typeof isActive !== 'boolean') {
    errors.push({ field: 'isActive', message: '"isActive" must be boolean.' });
  }

  if (description !== undefined && description !== null) {
    if (typeof description !== 'string' || description.length > 500) {
      errors.push({ field: 'description', message: '"description" must be a string ≤ 500 chars.' });
    }
  }

  if (errors.length) {throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);}
  if (url) {req.body.url = url.trim();}
  next();
};

const validateWebhookId = (req, res, next) => {
  const { id } = req.params;
  if (!id || !UUID_REGEX.test(id)) {
    throw new AppError('A valid webhook ID is required.', 400, 'VALIDATION_ERROR');
  }
  next();
};

const validateListEvents = (req, res, next) => {
  const errors = [];
  const { limit, offset, status } = req.query;

  if (limit !== undefined) {
    const n = parseInt(limit, 10);
    if (Number.isNaN(n) || n < 1 || n > 100) {
      errors.push({ field: 'limit', message: '"limit" must be between 1 and 100.' });
    }
  }
  if (offset !== undefined) {
    const n = parseInt(offset, 10);
    if (Number.isNaN(n) || n < 0) {
      errors.push({ field: 'offset', message: '"offset" must be 0 or greater.' });
    }
  }
  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: `"status" must be one of: ${VALID_STATUSES.join(', ')}.` });
  }

  if (errors.length) {throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);}
  next();
};

module.exports = {
  validateCreateWebhook,
  validateUpdateWebhook,
  validateWebhookId,
  validateListEvents,
};
