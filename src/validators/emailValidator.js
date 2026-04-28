/**
 * Email validators
 * Input validation for email sending endpoints
 */

const { AppError } = require('../middleware/errorHandler');
const { EMAIL_REGEX, UUID_REGEX, isSafeForSmtpHeader } = require('./common');
const config = require('../config');

const VALID_STATUSES = ['queued', 'sent', 'delivered', 'bounced', 'failed'];

// Allowed MIME types for attachments (common document, image, archive types).
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/zip',
  'application/gzip',
  'application/x-tar',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/octet-stream',
  'text/plain',
  'text/csv',
  'text/html',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
]);

const validateSendEmail = (req, res, next) => {
  const errors = [];
  const { from, to, subject, text, html, mailboxId } = req.body;

  if (mailboxId !== undefined && mailboxId !== null) {
    if (typeof mailboxId !== 'string' || !UUID_REGEX.test(mailboxId)) {
      errors.push({ field: 'mailboxId', message: '"mailboxId" must be a valid UUID when provided.' });
    }
  }

  // Validate "from" email
  if (!from || typeof from !== 'string') {
    errors.push({ field: 'from', message: '"from" email address is required.' });
  } else if (!EMAIL_REGEX.test(from.trim())) {
    errors.push({ field: 'from', message: '"from" must be a valid email address.' });
  }

  // Validate "to" — string or array of strings
  if (!to) {
    errors.push({ field: 'to', message: '"to" email address is required.' });
  } else if (typeof to === 'string') {
    if (!EMAIL_REGEX.test(to.trim())) {
      errors.push({ field: 'to', message: '"to" must be a valid email address.' });
    }
  } else if (Array.isArray(to)) {
    if (to.length === 0) {
      errors.push({ field: 'to', message: '"to" must contain at least one email address.' });
    }
    to.forEach((email, index) => {
      if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
        errors.push({ field: `to[${index}]`, message: `"to[${index}]" must be a valid email address.` });
      }
    });
  } else {
    errors.push({ field: 'to', message: '"to" must be a string or array of email addresses.' });
  }

  // SMTP header injection prevention
  const headerFields = { from, subject };
  for (const [field, value] of Object.entries(headerFields)) {
    if (value && typeof value === 'string' && !isSafeForSmtpHeader(value)) {
      errors.push({ field, message: `"${field}" contains invalid characters (CR/LF not allowed).` });
    }
  }

  // Validate subject
  if (!subject || typeof subject !== 'string') {
    errors.push({ field: 'subject', message: '"subject" is required.' });
  } else if (subject.trim().length === 0) {
    errors.push({ field: 'subject', message: '"subject" cannot be empty.' });
  } else if (subject.length > 998) {
    errors.push({ field: 'subject', message: '"subject" must be 998 characters or fewer.' });
  }

  // Validate body (at least one of text or html required)
  if ((!text || typeof text !== 'string' || text.trim().length === 0) &&
      (!html || typeof html !== 'string' || html.trim().length === 0)) {
    errors.push({ field: 'text/html', message: 'At least one of "text" or "html" body is required.' });
  }

  // ─── Validate attachments (optional) ──────────────────────────
  const { attachments } = req.body;
  if (attachments !== undefined && attachments !== null) {
    if (!Array.isArray(attachments)) {
      errors.push({ field: 'attachments', message: '"attachments" must be an array.' });
    } else {
      const maxCount = config.attachments.maxCount;
      const maxTotalSize = config.attachments.maxTotalSize;

      if (attachments.length > maxCount) {
        errors.push({
          field: 'attachments',
          message: `Too many attachments. Maximum ${maxCount} allowed.`,
        });
      }

      let totalSize = 0;
      attachments.forEach((att, i) => {
        if (!att || typeof att !== 'object') {
          errors.push({ field: `attachments[${i}]`, message: `attachments[${i}] must be an object.` });
          return;
        }
        if (!att.filename || typeof att.filename !== 'string' || att.filename.trim().length === 0) {
          errors.push({ field: `attachments[${i}].filename`, message: `attachments[${i}].filename is required.` });
        }
        if (!att.content || typeof att.content !== 'string') {
          errors.push({ field: `attachments[${i}].content`, message: `attachments[${i}].content (base64) is required.` });
        } else {
          // Estimate raw size from base64 length
          const rawSize = Math.ceil((att.content.length * 3) / 4);
          totalSize += rawSize;
        }
        if (att.contentType && !ALLOWED_MIME_TYPES.has(att.contentType)) {
          errors.push({
            field: `attachments[${i}].contentType`,
            message: `attachments[${i}].contentType "${att.contentType}" is not allowed.`,
          });
        }
      });

      if (totalSize > maxTotalSize) {
        errors.push({
          field: 'attachments',
          message: `Total attachment size exceeds ${Math.round(maxTotalSize / 1024 / 1024)}MB limit.`,
        });
      }
    }
  }

  if (errors.length > 0) {
    throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);
  }

  // Sanitize
  req.body.from = from.trim();
  req.body.to = typeof to === 'string' ? [to.trim()] : to.map((e) => e.trim());
  req.body.subject = subject.trim();

  next();
};

const validateListLogs = (req, res, next) => {
  const errors = [];
  const { limit, offset, status, domainId } = req.query;

  if (limit !== undefined) {
    const n = parseInt(limit, 10);
    if (isNaN(n) || n < 1 || n > 100) {
      errors.push({ field: 'limit', message: '"limit" must be between 1 and 100.' });
    }
    req.query.limit = n;
  }

  if (offset !== undefined) {
    const n = parseInt(offset, 10);
    if (isNaN(n) || n < 0) {
      errors.push({ field: 'offset', message: '"offset" must be 0 or greater.' });
    }
    req.query.offset = n;
  }

  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: `"status" must be one of: ${VALID_STATUSES.join(', ')}.` });
  }

  if (domainId !== undefined && !UUID_REGEX.test(domainId)) {
    errors.push({ field: 'domainId', message: '"domainId" must be a valid UUID.' });
  }

  if (errors.length > 0) {
    throw new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors);
  }

  next();
};

const validateLogId = (req, res, next) => {
  const { logId } = req.params;

  if (!logId || !UUID_REGEX.test(logId)) {
    throw new AppError('A valid email log ID is required.', 400, 'VALIDATION_ERROR');
  }

  next();
};

module.exports = {
  validateSendEmail,
  validateListLogs,
  validateLogId,
};
