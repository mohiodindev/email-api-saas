/**
 * Inbound Email Routes
 *
 * POST /parse          Parse a raw RFC822 email and return structured data
 * POST /webhook        Receive inbound email from provider webhooks
 *                      (SendGrid Inbound Parse, Mailgun Routes, etc.)
 */

const { Router } = require('express');
const ctrl = require('../controllers/inboundEmailController');

const router = Router();

router.post('/parse', ctrl.parseEmail);
router.post('/webhook', ctrl.handleProviderWebhook);

module.exports = router;
