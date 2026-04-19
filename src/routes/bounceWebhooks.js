/**
 * Bounce Webhook Routes
 *
 * Provider webhook endpoints (public — authenticated by provider signatures):
 *   POST /bounce/ses        Amazon SES SNS notifications
 *   POST /bounce/sendgrid   SendGrid Event Webhook
 *   POST /bounce/mailgun    Mailgun Webhooks
 *
 * Tenant-facing endpoints (JWT auth):
 *   GET  /bounces           List bounce events
 *   GET  /bounces/stats     Bounce statistics
 */

const { Router } = require('express');
const ctrl = require('../controllers/bounceWebhookController');

const router = Router();

// Provider webhook endpoints (no JWT — verified by provider signature)
router.post('/bounce/ses', ctrl.handleSes);
router.post('/bounce/sendgrid', ctrl.handleSendGrid);
router.post('/bounce/mailgun', ctrl.handleMailgun);

module.exports = router;
