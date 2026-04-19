/**
 * Webhook Controller
 * HTTP layer for tenant-facing webhook management.
 */

const webhookService = require('../services/webhookService');
const { success, created, noContent } = require('../utils/response');

const createWebhook = async (req, res, next) => {
  try {
    const { url, events, description } = req.body;
    const result = await webhookService.createWebhook({
      userId: req.user.id,
      url,
      events: events || [],
      description,
    });
    // Secret is returned ONCE here — never again.
    return created(res, {
      message: 'Webhook created. Store the secret now — it will not be shown again.',
      webhook: result.webhook,
      secret: result.secret,
    });
  } catch (err) {
    next(err);
  }
};

const listWebhooks = async (req, res, next) => {
  try {
    const webhooks = await webhookService.listWebhooks(req.user.id);
    return success(res, { webhooks });
  } catch (err) {
    next(err);
  }
};

const getWebhook = async (req, res, next) => {
  try {
    const webhook = await webhookService.getWebhook(req.user.id, req.params.id);
    return success(res, { webhook });
  } catch (err) {
    next(err);
  }
};

const updateWebhook = async (req, res, next) => {
  try {
    const { url, events, isActive, description } = req.body;
    const webhook = await webhookService.updateWebhook(req.user.id, req.params.id, {
      url,
      events,
      isActive,
      description,
    });
    return success(res, { webhook });
  } catch (err) {
    next(err);
  }
};

const rotateSecret = async (req, res, next) => {
  try {
    const result = await webhookService.rotateSecret(req.user.id, req.params.id);
    return success(res, {
      message: 'Webhook secret rotated. Store the new secret now — it will not be shown again.',
      webhook: result.webhook,
      secret: result.secret,
    });
  } catch (err) {
    next(err);
  }
};

const deleteWebhook = async (req, res, next) => {
  try {
    await webhookService.deleteWebhook(req.user.id, req.params.id);
    return noContent(res);
  } catch (err) {
    next(err);
  }
};

const listEvents = async (req, res, next) => {
  try {
    const { limit, offset, status } = req.query;
    const result = await webhookService.listEvents(req.user.id, req.params.id, {
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      status,
    });
    return success(res, { events: result.events }, 200, {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  } catch (err) {
    next(err);
  }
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
