/**
 * Webhook Dispatcher Service
 *
 * Public API (called from other services):
 *   emitEvent({ userId, eventType, payload })
 *     Fans the event out to every active webhook for this user/event,
 *     creates a `webhook_events` row per subscriber and pushes a delivery
 *     job onto BullMQ for the worker to POST.
 *
 *   deliverEvent(eventId)
 *     Worker-side: HTTP POSTs the payload to the subscriber URL with an
 *     HMAC-SHA256 signature. Handles status-code classification, updates
 *     the event row, and throws on transient errors so BullMQ retries.
 *
 *   generateSecret()
 *     Creates a cryptographically-strong webhook secret to return to the
 *     tenant exactly once at creation time.
 */

const crypto = require('crypto');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const webhookRepository = require('../repositories/webhookRepository');
const { addWebhookJob } = require('../queues/webhookQueue');
const { encrypt, decrypt } = require('../utils/encryption');
const logger = require('../utils/logger');

const WEBHOOK_TIMEOUT_MS = parseInt(process.env.WEBHOOK_TIMEOUT_MS, 10) || 10000;
const MAX_ATTEMPTS = parseInt(process.env.WEBHOOK_MAX_ATTEMPTS, 10) || 8;

const ALLOWED_EVENTS = [
  'email.sent',
  'email.delivered',
  'email.failed',
  'email.bounced',
  'email.opened',
  'email.clicked',
];

/**
 * Produce a URL-safe 256-bit secret (base64).
 */
const generateSecret = () => crypto.randomBytes(32).toString('base64url');

/**
 * Sign the delivery body with HMAC-SHA256. The signed string matches the
 * scheme used by incoming webhook verification in middleware/webhookAuth.js:
 *   "{timestamp}.{rawBody}"
 */
const sign = (rawBody, secret, timestamp) =>
  crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

/**
 * Fan-out entry point — called from services/workers when something happens.
 * Returns the list of created event ids (useful for tests).
 */
const emitEvent = async ({ userId, eventType, payload }) => {
  if (!userId || !eventType) {
    throw new Error('emitEvent requires userId and eventType');
  }
  if (!ALLOWED_EVENTS.includes(eventType)) {
    logger.warn('emitEvent: unknown event type', { eventType });
    return [];
  }

  const subscribers = await webhookRepository.listActiveForUserAndEvent(userId, eventType);
  if (subscribers.length === 0) {
    return [];
  }

  const eventIds = [];
  for (const wh of subscribers) {
    try {
      const evt = await webhookRepository.createEvent({
        webhookId: wh.id,
        userId,
        eventType,
        payload,
      });
      eventIds.push(evt.id);

      await addWebhookJob({ eventId: evt.id });
    } catch (err) {
      logger.error('Failed to queue webhook event', {
        webhookId: wh.id,
        userId,
        eventType,
        error: err.message,
      });
    }
  }

  logger.debug('Webhook fan-out', { userId, eventType, subscribers: subscribers.length });
  return eventIds;
};

/**
 * Perform an HTTP(S) POST with a manual timeout and return
 * { statusCode, body }. Throws on network/timeout errors.
 */
const httpPost = (urlStr, body, headers) =>
  new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch (e) {
      return reject(new Error(`Invalid webhook URL: ${e.message}`));
    }

    const client = parsed.protocol === 'https:' ? https : http;

    const req = client.request(
      {
        method: 'POST',
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname + parsed.search,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'User-Agent': 'email-api-saas-webhook/1.0',
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks).toString('utf8').slice(0, 2048);
          resolve({ statusCode: res.statusCode, body: buf });
        });
      },
    );

    req.setTimeout(WEBHOOK_TIMEOUT_MS, () => {
      req.destroy(new Error(`Webhook request timed out after ${WEBHOOK_TIMEOUT_MS}ms`));
    });

    req.on('error', (err) => reject(err));
    req.write(body);
    req.end();
  });

/**
 * Worker-side: actually deliver an event. Called by webhookWorker.
 * Updates status in DB; throws on transient failure (so BullMQ retries).
 */
const deliverEvent = async (eventId, attemptsMade = 0) => {
  const event = await webhookRepository.findEventById(eventId);
  if (!event) {
    logger.warn('Webhook event not found', { eventId });
    return { status: 'missing' };
  }

  if (event.status === 'delivered' || event.status === 'dead_letter') {
    return { status: event.status };
  }

  const webhook = await webhookRepository.findWebhookById(event.webhook_id, event.user_id);
  if (!webhook) {
    await webhookRepository.updateEventStatus(event.id, {
      status: 'dead_letter',
      error: 'Webhook deleted',
    });
    return { status: 'dead_letter', reason: 'webhook_deleted' };
  }
  if (!webhook.is_active) {
    await webhookRepository.updateEventStatus(event.id, {
      status: 'dead_letter',
      error: 'Webhook deactivated',
    });
    return { status: 'dead_letter', reason: 'webhook_inactive' };
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({
    id: event.id,
    type: event.event_type,
    created_at: event.created_at,
    data: event.payload,
  });

  const secret = decrypt(webhook.secret);
  const signature = sign(body, secret, timestamp);

  let httpRes;
  try {
    httpRes = await httpPost(webhook.url, body, {
      'X-Webhook-Signature': signature,
      'X-Webhook-Timestamp': timestamp,
      'X-Webhook-Event': event.event_type,
      'X-Webhook-Id': event.id,
      'X-Webhook-Attempt': String(attemptsMade + 1),
    });
  } catch (err) {
    await webhookRepository.updateEventStatus(event.id, {
      status: attemptsMade + 1 >= MAX_ATTEMPTS ? 'dead_letter' : 'pending',
      error: err.message,
    });
    await webhookRepository.recordWebhookFailure(webhook.id);
    logger.warn('Webhook delivery network error', {
      eventId: event.id,
      webhookId: webhook.id,
      attempt: attemptsMade + 1,
      error: err.message,
    });
    // Transient — let BullMQ retry.
    throw err;
  }

  const { statusCode, body: resBody } = httpRes;
  const isSuccess = statusCode >= 200 && statusCode < 300;

  if (isSuccess) {
    await webhookRepository.updateEventStatus(event.id, {
      status: 'delivered',
      httpStatus: statusCode,
    });
    await webhookRepository.recordWebhookSuccess(webhook.id);
    logger.info('Webhook delivered', {
      eventId: event.id,
      webhookId: webhook.id,
      statusCode,
      attempt: attemptsMade + 1,
    });
    return { status: 'delivered', statusCode };
  }

  // 4xx (except 408/429) = permanent — do not retry.
  const isPermanentClientError =
    statusCode >= 400 && statusCode < 500 && statusCode !== 408 && statusCode !== 429;

  await webhookRepository.recordWebhookFailure(webhook.id);

  if (isPermanentClientError || attemptsMade + 1 >= MAX_ATTEMPTS) {
    await webhookRepository.updateEventStatus(event.id, {
      status: 'dead_letter',
      httpStatus: statusCode,
      error: `HTTP ${statusCode}: ${resBody.slice(0, 512)}`,
    });
    logger.warn('Webhook dead-lettered', {
      eventId: event.id,
      webhookId: webhook.id,
      statusCode,
      attempts: attemptsMade + 1,
    });
    return { status: 'dead_letter', statusCode };
  }

  // Transient 5xx / 408 / 429 → retry.
  await webhookRepository.updateEventStatus(event.id, {
    status: 'pending',
    httpStatus: statusCode,
    error: `HTTP ${statusCode}: ${resBody.slice(0, 512)}`,
  });

  const err = new Error(`Webhook returned HTTP ${statusCode}`);
  err.statusCode = statusCode;
  throw err;
};

module.exports = {
  emitEvent,
  deliverEvent,
  generateSecret,
  sign,
  ALLOWED_EVENTS,
  // Exposed for admin/ops tooling
  encryptSecret: encrypt,
};
