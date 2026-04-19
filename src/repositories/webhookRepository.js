/**
 * Webhook Repository
 * DB access for the `webhooks` + `webhook_events` tables.
 */

const { query } = require('../config/database');

const WEBHOOK_COLS = `
  id, user_id, url, secret, events, is_active, description,
  last_success_at, last_failure_at, consecutive_failures,
  created_at, updated_at
`;

const EVENT_COLS = `
  id, webhook_id, user_id, event_type, payload, status, attempts,
  last_http_status, last_error, last_attempt_at, delivered_at, created_at
`;

// ─── Webhooks ─────────────────────────────────────────────────

const createWebhook = async ({
  userId,
  url,
  secretEncrypted,
  events = [],
  description = null,
}) => {
  const result = await query(
    `INSERT INTO webhooks (user_id, url, secret, events, description)
     VALUES ($1, $2, $3, $4::text[], $5)
     RETURNING ${WEBHOOK_COLS}`,
    [userId, url, secretEncrypted, events, description],
  );
  return result.rows[0];
};

const findWebhookById = async (id, userId) => {
  const result = await query(
    `SELECT ${WEBHOOK_COLS} FROM webhooks WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  return result.rows[0] || null;
};

const listWebhooksForUser = async (userId) => {
  const result = await query(
    `SELECT ${WEBHOOK_COLS} FROM webhooks
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId],
  );
  return result.rows;
};

const listActiveForUserAndEvent = async (userId, eventType) => {
  const result = await query(
    `SELECT ${WEBHOOK_COLS} FROM webhooks
     WHERE user_id = $1
       AND is_active = true
       AND (cardinality(events) = 0 OR $2 = ANY(events))`,
    [userId, eventType],
  );
  return result.rows;
};

const updateWebhook = async (id, userId, fields) => {
  const allowed = ['url', 'events', 'is_active', 'description', 'secret'];
  const clauses = [];
  const values = [];
  let idx = 1;

  for (const key of allowed) {
    if (key in fields) {
      clauses.push(`${key} = $${idx++}`);
      values.push(fields[key]);
    }
  }
  if (clauses.length === 0) {return findWebhookById(id, userId);}

  clauses.push('updated_at = NOW()');
  values.push(id, userId);

  const result = await query(
    `UPDATE webhooks SET ${clauses.join(', ')}
     WHERE id = $${idx++} AND user_id = $${idx}
     RETURNING ${WEBHOOK_COLS}`,
    values,
  );
  return result.rows[0] || null;
};

const deleteWebhook = async (id, userId) => {
  const result = await query(
    'DELETE FROM webhooks WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, userId],
  );
  return result.rowCount > 0;
};

const recordWebhookSuccess = async (id) => {
  await query(
    `UPDATE webhooks
     SET last_success_at = NOW(),
         consecutive_failures = 0,
         updated_at = NOW()
     WHERE id = $1`,
    [id],
  );
};

const recordWebhookFailure = async (id) => {
  await query(
    `UPDATE webhooks
     SET last_failure_at = NOW(),
         consecutive_failures = consecutive_failures + 1,
         updated_at = NOW()
     WHERE id = $1`,
    [id],
  );
};

// ─── Webhook events ───────────────────────────────────────────

const createEvent = async ({ webhookId, userId, eventType, payload }) => {
  const result = await query(
    `INSERT INTO webhook_events (webhook_id, user_id, event_type, payload)
     VALUES ($1, $2, $3, $4)
     RETURNING ${EVENT_COLS}`,
    [webhookId, userId, eventType, payload],
  );
  return result.rows[0];
};

const updateEventStatus = async (
  id,
  { status, httpStatus, error, incrementAttempt = true },
) => {
  const attemptClause = incrementAttempt ? ', attempts = attempts + 1' : '';
  const result = await query(
    `UPDATE webhook_events
     SET status = $1,
         last_http_status = $2,
         last_error = $3,
         last_attempt_at = NOW(),
         delivered_at = CASE WHEN $1 = 'delivered'::webhook_event_status THEN NOW() ELSE delivered_at END
         ${attemptClause}
     WHERE id = $4
     RETURNING ${EVENT_COLS}`,
    [status, httpStatus || null, error || null, id],
  );
  return result.rows[0] || null;
};

const findEventById = async (id) => {
  const result = await query(
    `SELECT ${EVENT_COLS} FROM webhook_events WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const listEventsForWebhook = async (
  webhookId,
  userId,
  { limit = 50, offset = 0, status } = {},
) => {
  const conditions = ['webhook_id = $1', 'user_id = $2'];
  const values = [webhookId, userId];
  let idx = 3;

  if (status) {
    conditions.push(`status = $${idx++}`);
    values.push(status);
  }

  const countResult = await query(
    `SELECT COUNT(*) as total FROM webhook_events WHERE ${conditions.join(' AND ')}`,
    values,
  );

  const result = await query(
    `SELECT ${EVENT_COLS} FROM webhook_events
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    [...values, limit, offset],
  );

  return {
    events: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

module.exports = {
  createWebhook,
  findWebhookById,
  listWebhooksForUser,
  listActiveForUserAndEvent,
  updateWebhook,
  deleteWebhook,
  recordWebhookSuccess,
  recordWebhookFailure,
  createEvent,
  updateEventStatus,
  findEventById,
  listEventsForWebhook,
};
