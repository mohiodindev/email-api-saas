/**
 * Webhook Routes (tenant-facing, JWT-authenticated)
 *
 * POST   /api/v1/webhooks              Create webhook (secret returned ONCE)
 * GET    /api/v1/webhooks              List webhooks
 * GET    /api/v1/webhooks/:id          Fetch one
 * PATCH  /api/v1/webhooks/:id          Update (url / events / isActive / description)
 * POST   /api/v1/webhooks/:id/rotate   Rotate signing secret (returns new secret ONCE)
 * DELETE /api/v1/webhooks/:id          Remove
 * GET    /api/v1/webhooks/:id/events   List delivery attempts
 */

const express = require('express');
const controller = require('../controllers/webhookController');
const { authenticate } = require('../middleware/auth');
const {
  validateCreateWebhook,
  validateUpdateWebhook,
  validateWebhookId,
  validateListEvents,
} = require('../validators/webhookValidator');

const router = express.Router();
router.use(authenticate);

router.post('/', validateCreateWebhook, controller.createWebhook);
router.get('/', controller.listWebhooks);
router.get('/:id', validateWebhookId, controller.getWebhook);
router.patch('/:id', validateWebhookId, validateUpdateWebhook, controller.updateWebhook);
router.post('/:id/rotate', validateWebhookId, controller.rotateSecret);
router.delete('/:id', validateWebhookId, controller.deleteWebhook);
router.get('/:id/events', validateWebhookId, validateListEvents, controller.listEvents);

module.exports = router;
