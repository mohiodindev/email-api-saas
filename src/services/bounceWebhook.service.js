/**
 * Bounce Webhook Service
 *
 * Processes inbound bounce/complaint notifications from email providers:
 *   - Amazon SES (via SNS HTTP subscription)
 *   - SendGrid (Event Webhook)
 *   - Mailgun (Webhooks)
 *
 * Auto-suppression: hard bounces and complaints automatically add the
 * recipient to the suppression_list so future sends are blocked.
 */

const crypto = require('crypto');
const bounceRepo = require('../repositories/bounceRepository');
const { query } = require('../config/database');
const logger = require('../utils/logger');

// ── Provider Parsers ─────────────────────────────────────────

/**
 * Parse Amazon SES bounce/complaint notification (SNS → HTTP POST).
 * SNS wraps the SES notification inside a JSON envelope.
 */
const parseSesNotification = (body) => {
  const events = [];

  // SNS subscription confirmation
  if (body.Type === 'SubscriptionConfirmation') {
    return { confirmSubscription: true, subscribeUrl: body.SubscribeURL };
  }

  let message = body;
  if (body.Type === 'Notification' && typeof body.Message === 'string') {
    message = JSON.parse(body.Message);
  }

  const notifType = message.notificationType || message.eventType;

  if (notifType === 'Bounce') {
    const bounce = message.bounce || {};
    const bounceType = bounce.bounceType === 'Permanent' ? 'hard' : 'soft';
    for (const recipient of bounce.bouncedRecipients || []) {
      events.push({
        email: (recipient.emailAddress || '').toLowerCase(),
        bounceType,
        diagnosticCode: recipient.diagnosticCode || bounce.bounceSubType || null,
        providerEventId: bounce.feedbackId || null,
      });
    }
  } else if (notifType === 'Complaint') {
    const complaint = message.complaint || {};
    for (const recipient of complaint.complainedRecipients || []) {
      events.push({
        email: (recipient.emailAddress || '').toLowerCase(),
        bounceType: 'complaint',
        diagnosticCode: complaint.complaintSubType || complaint.complaintFeedbackType || null,
        providerEventId: complaint.feedbackId || null,
      });
    }
  }

  return { events, raw: body };
};

/**
 * Parse SendGrid Event Webhook payload (array of event objects).
 */
const parseSendGridEvents = (body) => {
  const events = [];
  const items = Array.isArray(body) ? body : [body];

  for (const item of items) {
    const eventType = (item.event || '').toLowerCase();
    let bounceType = null;

    if (eventType === 'bounce') {
      bounceType = item.type === 'blocked' ? 'soft' : 'hard';
    } else if (eventType === 'dropped') {
      bounceType = 'hard';
    } else if (eventType === 'spamreport') {
      bounceType = 'complaint';
    } else if (eventType === 'unsubscribe' || eventType === 'group_unsubscribe') {
      bounceType = 'unsubscribe';
    } else {
      continue;
    }

    events.push({
      email: (item.email || '').toLowerCase(),
      bounceType,
      diagnosticCode: item.reason || item.response || null,
      providerEventId: item.sg_event_id || item.sg_message_id || null,
    });
  }

  return { events, raw: body };
};

/**
 * Parse Mailgun webhook payload.
 */
const parseMailgunEvents = (body) => {
  const events = [];
  const eventData = body['event-data'] || body;
  const eventType = (eventData.event || '').toLowerCase();

  let bounceType = null;
  if (eventType === 'failed') {
    bounceType = eventData.severity === 'permanent' ? 'hard' : 'soft';
  } else if (eventType === 'complained') {
    bounceType = 'complaint';
  } else if (eventType === 'unsubscribed') {
    bounceType = 'unsubscribe';
  }

  if (bounceType) {
    const recipient = eventData.recipient || eventData.message?.headers?.to || '';
    events.push({
      email: recipient.toLowerCase(),
      bounceType,
      diagnosticCode: eventData['delivery-status']?.description
        || eventData['delivery-status']?.message
        || null,
      providerEventId: eventData.id || null,
    });
  }

  return { events, raw: body };
};

// ── Signature Verification ───────────────────────────────────

/**
 * Verify SendGrid Event Webhook signature (v3).
 * Uses the public key from SENDGRID_WEBHOOK_VERIFICATION_KEY env var.
 */
const verifySendGridSignature = (publicKey, payload, signature, timestamp) => {
  if (!publicKey || !signature || !timestamp) {return false;}
  try {
    const timestampPayload = timestamp + payload;
    const decodedSignature = Buffer.from(signature, 'base64');
    const verifier = crypto.createVerify('sha256');
    verifier.update(timestampPayload);
    return verifier.verify(publicKey, decodedSignature);
  } catch {
    return false;
  }
};

/**
 * Verify Mailgun webhook signature.
 * Uses MAILGUN_WEBHOOK_SIGNING_KEY env var.
 */
const verifyMailgunSignature = (signingKey, timestamp, token, signature) => {
  if (!signingKey || !signature) {return false;}
  try {
    const encodedToken = crypto
      .createHmac('sha256', signingKey)
      .update(timestamp + token)
      .digest('hex');
    return encodedToken === signature;
  } catch {
    return false;
  }
};

// ── Core Processing ──────────────────────────────────────────

/**
 * Look up the user_id from an email address by checking email_logs
 * for the most recent send to that address.
 */
const resolveUserId = async (email) => {
  const result = await query(
    `SELECT user_id, id AS email_log_id FROM email_logs
     WHERE to_email = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [email],
  );
  return result.rows[0] || null;
};

/**
 * Process parsed bounce events — store in bounce_events table and
 * auto-suppress hard bounces and complaints.
 */
const processEvents = async (events, provider, rawPayload) => {
  const results = [];

  for (const event of events) {
    try {
      // Look up user from email_logs
      const lookup = await resolveUserId(event.email);
      if (!lookup) {
        logger.warn('Bounce event for unknown recipient — skipping', {
          email: event.email,
          provider,
          bounceType: event.bounceType,
        });
        results.push({ email: event.email, status: 'skipped', reason: 'unknown_recipient' });
        continue;
      }

      const shouldSuppress = event.bounceType === 'hard' || event.bounceType === 'complaint';

      // Store bounce event
      const bounceEvent = await bounceRepo.createBounceEvent({
        userId: lookup.user_id,
        email: event.email,
        bounceType: event.bounceType,
        provider,
        providerEventId: event.providerEventId,
        emailLogId: lookup.email_log_id,
        rawPayload,
        diagnosticCode: event.diagnosticCode,
        suppressed: shouldSuppress,
      });

      // Auto-suppress hard bounces and complaints
      if (shouldSuppress) {
        const reason = event.bounceType === 'complaint'
          ? `complaint_${provider}`
          : `hard_bounce_${provider}`;
        await bounceRepo.addToSuppressionList(lookup.user_id, event.email, reason);
        logger.info('Auto-suppressed email after bounce', {
          email: event.email,
          bounceType: event.bounceType,
          provider,
          userId: lookup.user_id,
        });
      }

      // Update email_logs status (enum: queued, sent, delivered, bounced, failed)
      if (lookup.email_log_id) {
        const newStatus = 'bounced'; // complaints also mark as bounced (enum has no 'complained')
        await query(
          `UPDATE email_logs SET status = $1, updated_at = NOW()
           WHERE id = $2 AND status NOT IN ('bounced', 'failed')`,
          [newStatus, lookup.email_log_id],
        );
      }

      results.push({
        email: event.email,
        status: 'processed',
        bounceEventId: bounceEvent.id,
        suppressed: shouldSuppress,
      });
    } catch (err) {
      logger.error('Failed to process bounce event', {
        email: event.email,
        provider,
        error: err.message,
      });
      results.push({ email: event.email, status: 'error', reason: err.message });
    }
  }

  return results;
};

module.exports = {
  parseSesNotification,
  parseSendGridEvents,
  parseMailgunEvents,
  verifySendGridSignature,
  verifyMailgunSignature,
  processEvents,
  resolveUserId,
};
