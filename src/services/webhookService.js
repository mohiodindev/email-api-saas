/**
 * Webhook Management Service
 *
 * Tenant-facing CRUD on /webhooks and /webhooks/:id/events.
 * The signing secret is *only* returned in cleartext on POST /webhooks;
 * subsequent GETs return `null` for the secret field.
 */

const webhookRepository = require('../repositories/webhookRepository');
const webhookDispatcher = require('./webhookDispatcher.service');
const { encrypt } = require('../utils/encryption');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const sanitize = (wh) => {
  if (!wh) {return null;}
  const { secret: _sec, ...rest } = wh; // eslint-disable-line no-unused-vars
  return { ...rest, secret: null }; // never leak the encrypted blob
};

const createWebhook = async ({ userId, url, events = [], description }) => {
  if (!url) {
    throw new AppError('Webhook URL is required.', 400, 'WEBHOOK_URL_REQUIRED');
  }
  if (!/^https?:\/\//i.test(url)) {
    throw new AppError('Webhook URL must start with http:// or https://.', 400, 'WEBHOOK_URL_INVALID');
  }

  const invalid = events.filter((e) => !webhookDispatcher.ALLOWED_EVENTS.includes(e));
  if (invalid.length > 0) {
    throw new AppError(
      `Unknown event types: ${invalid.join(', ')}. Allowed: ${webhookDispatcher.ALLOWED_EVENTS.join(', ')}.`,
      400,
      'WEBHOOK_EVENT_INVALID',
    );
  }

  const secret = webhookDispatcher.generateSecret();
  const encryptedSecret = encrypt(secret) || secret; // fallback passthrough when DKIM key not set

  const wh = await webhookRepository.createWebhook({
    userId,
    url,
    secretEncrypted: encryptedSecret,
    events,
    description: description || null,
  });

  logger.info('Webhook created', { webhookId: wh.id, userId, url });

  // Only place we ever return cleartext secret.
  return {
    webhook: sanitize(wh),
    secret,
  };
};

const listWebhooks = (userId) =>
  webhookRepository.listWebhooksForUser(userId).then((rows) => rows.map(sanitize));

const getWebhook = async (userId, id) => {
  const wh = await webhookRepository.findWebhookById(id, userId);
  if (!wh) {throw new AppError('Webhook not found.', 404, 'WEBHOOK_NOT_FOUND');}
  return sanitize(wh);
};

const updateWebhook = async (userId, id, { url, events, isActive, description }) => {
  const existing = await webhookRepository.findWebhookById(id, userId);
  if (!existing) {throw new AppError('Webhook not found.', 404, 'WEBHOOK_NOT_FOUND');}

  if (url !== undefined && !/^https?:\/\//i.test(url)) {
    throw new AppError('Webhook URL must start with http:// or https://.', 400, 'WEBHOOK_URL_INVALID');
  }
  if (events !== undefined) {
    const invalid = events.filter((e) => !webhookDispatcher.ALLOWED_EVENTS.includes(e));
    if (invalid.length > 0) {
      throw new AppError(
        `Unknown event types: ${invalid.join(', ')}.`,
        400,
        'WEBHOOK_EVENT_INVALID',
      );
    }
  }

  const updated = await webhookRepository.updateWebhook(id, userId, {
    ...(url !== undefined ? { url } : {}),
    ...(events !== undefined ? { events } : {}),
    ...(isActive !== undefined ? { is_active: isActive } : {}),
    ...(description !== undefined ? { description } : {}),
  });

  return sanitize(updated);
};

const rotateSecret = async (userId, id) => {
  const existing = await webhookRepository.findWebhookById(id, userId);
  if (!existing) {throw new AppError('Webhook not found.', 404, 'WEBHOOK_NOT_FOUND');}

  const secret = webhookDispatcher.generateSecret();
  const encryptedSecret = encrypt(secret) || secret;

  const updated = await webhookRepository.updateWebhook(id, userId, {
    secret: encryptedSecret,
  });

  logger.info('Webhook secret rotated', { webhookId: id, userId });
  return { webhook: sanitize(updated), secret };
};

const deleteWebhook = async (userId, id) => {
  const removed = await webhookRepository.deleteWebhook(id, userId);
  if (!removed) {throw new AppError('Webhook not found.', 404, 'WEBHOOK_NOT_FOUND');}
  return true;
};

const listEvents = async (userId, webhookId, opts) => {
  const wh = await webhookRepository.findWebhookById(webhookId, userId);
  if (!wh) {throw new AppError('Webhook not found.', 404, 'WEBHOOK_NOT_FOUND');}
  return webhookRepository.listEventsForWebhook(webhookId, userId, opts);
};

module.exports = {
  createWebhook,
  listWebhooks,
  getWebhook,
  updateWebhook,
  rotateSecret,
  deleteWebhook,
  listEvents,
};
