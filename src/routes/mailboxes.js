/**
 * Mailbox Routes (JWT-authenticated tenant API)
 *
 * POST   /api/v1/mailboxes                      Create mailbox (requires verified domain)
 * GET    /api/v1/mailboxes                      List mailboxes for current user
 * GET    /api/v1/mailboxes/:id                  Fetch one
 * PATCH  /api/v1/mailboxes/:id/password         Rotate password
 * PATCH  /api/v1/mailboxes/:id/active           Activate / deactivate
 * DELETE /api/v1/mailboxes/:id                  Remove mailbox
 *
 * GET    /api/v1/mailboxes/:id/messages             List messages (folder filter)
 * GET    /api/v1/mailboxes/:id/messages/:messageId  Fetch one (marks as read)
 * POST   /api/v1/mailboxes/:id/messages/:messageId/move   { folder }
 * DELETE /api/v1/mailboxes/:id/messages/:messageId       Delete
 */

const express = require('express');
const controller = require('../controllers/mailboxController');
const emailController = require('../controllers/emailController');
const { authenticate } = require('../middleware/auth');
const { enforceMailboxRate } = require('../middleware/mailboxRateLimiter');
const { validateSendEmail } = require('../validators/emailValidator');
const {
  validateCreateMailbox,
  validateMailboxId,
  validateUpdatePassword,
  validateUpdateLimits,
  validateMessageListQuery,
  validateMoveMessage,
} = require('../validators/mailboxValidator');

const router = express.Router();
router.use(authenticate);

router.post('/', validateCreateMailbox, controller.createMailbox);
router.get('/', controller.listMailboxes);
router.get('/:id', validateMailboxId, controller.getMailbox);
router.patch('/:id/password', validateMailboxId, validateUpdatePassword, controller.updatePassword);
router.patch('/:id/limits', validateMailboxId, validateUpdateLimits, controller.updateLimits);
router.get('/:id/usage', validateMailboxId, controller.getUsage);
router.patch('/:id/active', validateMailboxId, controller.setActive);
router.delete('/:id', validateMailboxId, controller.deleteMailbox);

// Send via mailbox identity (JWT, not API key). The service enforces that
// the `from` address equals the mailbox email exactly. `enforceMailboxRate`
// rejects (HTTP 429) if the mailbox bucket at rate:mailbox:{id} is empty —
// the same bucket is re-checked in the worker as a safety net.
router.post(
  '/:id/send',
  validateMailboxId,
  enforceMailboxRate,
  validateSendEmail,
  emailController.sendFromMailbox,
);

router.get('/:id/messages', validateMailboxId, validateMessageListQuery, controller.listMessages);
router.get('/:id/messages/:messageId', validateMailboxId, controller.getMessage);
router.post('/:id/messages/:messageId/move', validateMailboxId, validateMoveMessage, controller.moveMessage);
router.delete('/:id/messages/:messageId', validateMailboxId, controller.deleteMessage);

// Signed S3 download URL for one attachment.
// Query params: ?redirect=1 → 302 instead of JSON.
router.get(
  '/:id/messages/:messageId/attachments/:index/download',
  validateMailboxId,
  controller.downloadAttachment,
);

module.exports = router;
