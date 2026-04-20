/**
 * Bounce Webhook Controller
 *
 * Endpoints:
 *   POST /api/v1/webhooks/bounce/ses        SES SNS bounce/complaint
 *   POST /api/v1/webhooks/bounce/sendgrid   SendGrid Event Webhook
 *   POST /api/v1/webhooks/bounce/mailgun    Mailgun Webhooks
 *   GET  /api/v1/bounces                    List user's bounce events
 *   GET  /api/v1/bounces/stats              Bounce stats summary
 */

const bounceService = require('../services/bounceWebhook.service');
const bounceRepo = require('../repositories/bounceRepository');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

// ── Provider Webhook Endpoints (public — signed by provider) ─

const handleSes = async (req, res, next) => {
  try {
    const result = bounceService.parseSesNotification(req.body);

    // Handle SNS subscription confirmation
    if (result.confirmSubscription) {
      logger.info('SES SNS subscription confirmation received', {
        subscribeUrl: result.subscribeUrl,
      });
      // Auto-confirm by fetching the URL — validate domain to prevent SSRF
      if (result.subscribeUrl) {
        try {
          const url = new URL(result.subscribeUrl);
          if (url.protocol === 'https:' && url.hostname.endsWith('.amazonaws.com')) {
            const https = require('https');
            https.get(result.subscribeUrl);
          } else {
            logger.warn('Rejected SNS subscribe URL — invalid domain', {
              url: result.subscribeUrl,
            });
          }
        } catch {
          // Non-critical — log and continue
        }
      }
      return res.json({ success: true, message: 'Subscription confirmed.' });
    }

    if (!result.events || result.events.length === 0) {
      return res.json({ success: true, message: 'No actionable events.' });
    }

    const processed = await bounceService.processEvents(result.events, 'ses', req.body);
    res.json({ success: true, data: { processed: processed.length, results: processed } });
  } catch (err) { next(err); }
};

const handleSendGrid = async (req, res, next) => {
  try {
    // Optional signature verification
    const verificationKey = process.env.SENDGRID_WEBHOOK_VERIFICATION_KEY;
    if (verificationKey) {
      const signature = req.headers['x-twilio-email-event-webhook-signature'];
      const timestamp = req.headers['x-twilio-email-event-webhook-timestamp'];
      const rawBody = JSON.stringify(req.body);
      if (!bounceService.verifySendGridSignature(verificationKey, rawBody, signature, timestamp)) {
        throw new AppError('Invalid SendGrid webhook signature.', 401, 'INVALID_SIGNATURE');
      }
    }

    const result = bounceService.parseSendGridEvents(req.body);
    if (!result.events || result.events.length === 0) {
      return res.json({ success: true, message: 'No actionable events.' });
    }

    const processed = await bounceService.processEvents(result.events, 'sendgrid', req.body);
    res.json({ success: true, data: { processed: processed.length, results: processed } });
  } catch (err) { next(err); }
};

const handleMailgun = async (req, res, next) => {
  try {
    // Optional signature verification
    const signingKey = process.env.MAILGUN_WEBHOOK_SIGNING_KEY;
    if (signingKey && req.body.signature) {
      const { timestamp, token, signature } = req.body.signature;
      if (!bounceService.verifyMailgunSignature(signingKey, timestamp, token, signature)) {
        throw new AppError('Invalid Mailgun webhook signature.', 401, 'INVALID_SIGNATURE');
      }
    }

    const result = bounceService.parseMailgunEvents(req.body);
    if (!result.events || result.events.length === 0) {
      return res.json({ success: true, message: 'No actionable events.' });
    }

    const processed = await bounceService.processEvents(result.events, 'mailgun', req.body);
    res.json({ success: true, data: { processed: processed.length, results: processed } });
  } catch (err) { next(err); }
};

// ── Tenant-facing endpoints (JWT auth) ───────────────────────

const listBounces = async (req, res, next) => {
  try {
    const { limit = 50, offset = 0, bounce_type, provider } = req.query;
    const data = await bounceRepo.listByUser(req.user.id, {
      limit: Math.min(parseInt(limit, 10) || 50, 100),
      offset: parseInt(offset, 10) || 0,
      bounceType: bounce_type,
      provider,
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

const getBounceStats = async (req, res, next) => {
  try {
    const { days = 30 } = req.query;
    const stats = await bounceRepo.getStats(req.user.id, {
      days: Math.min(parseInt(days, 10) || 30, 365),
    });
    res.json({ success: true, data: stats });
  } catch (err) { next(err); }
};

module.exports = {
  handleSes,
  handleSendGrid,
  handleMailgun,
  listBounces,
  getBounceStats,
};
