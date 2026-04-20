/**
 * Bounce Repository
 *
 * Data access for bounce_events table and suppression_list integration.
 */

const { query } = require('../config/database');

const createBounceEvent = async ({
  userId,
  email,
  bounceType,
  provider,
  providerEventId = null,
  emailLogId = null,
  rawPayload = {},
  diagnosticCode = null,
  suppressed = false,
}) => {
  const result = await query(
    `INSERT INTO bounce_events
       (user_id, email, bounce_type, provider, provider_event_id,
        email_log_id, raw_payload, diagnostic_code, suppressed)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
     RETURNING *`,
    [
      userId, email, bounceType, provider, providerEventId,
      emailLogId, JSON.stringify(rawPayload), diagnosticCode, suppressed,
    ],
  );
  return result.rows[0];
};

const findByUserAndEmail = async (userId, email) => {
  const result = await query(
    `SELECT * FROM bounce_events
     WHERE user_id = $1 AND email = $2
     ORDER BY created_at DESC`,
    [userId, email],
  );
  return result.rows;
};

const listByUser = async (userId, { limit = 50, offset = 0, bounceType, provider } = {}) => {
  const conditions = ['user_id = $1'];
  const values = [userId];
  let idx = 2;

  if (bounceType) {
    conditions.push(`bounce_type = $${idx++}`);
    values.push(bounceType);
  }
  if (provider) {
    conditions.push(`provider = $${idx++}`);
    values.push(provider);
  }

  values.push(limit, offset);
  const result = await query(
    `SELECT * FROM bounce_events
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC
     LIMIT $${idx++} OFFSET $${idx}`,
    values,
  );

  const countResult = await query(
    `SELECT COUNT(*) AS total FROM bounce_events WHERE ${conditions.join(' AND ')}`,
    values.slice(0, values.length - 2),
  );

  return {
    events: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

const getStats = async (userId, { days = 30 } = {}) => {
  const result = await query(
    `SELECT
       bounce_type,
       COUNT(*) AS count
     FROM bounce_events
     WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '1 day' * $2
     GROUP BY bounce_type
     ORDER BY count DESC`,
    [userId, days],
  );
  return result.rows;
};

// ── Suppression integration ──────────────────────────────────

const addToSuppressionList = async (_userId, email, reason) => {
  // Map detailed reason to enum value (bounce, complaint, manual, unsubscribe)
  let enumReason = 'bounce';
  if (reason && reason.startsWith('complaint')) {enumReason = 'complaint';}
  else if (reason === 'unsubscribe') {enumReason = 'unsubscribe';}
  else if (reason === 'manual') {enumReason = 'manual';}

  const result = await query(
    `INSERT INTO suppression_list (email, reason, source)
     VALUES ($1, $2::suppression_reason, $3)
     ON CONFLICT (email) DO UPDATE SET reason = $2::suppression_reason, source = $3
     RETURNING *`,
    [email, enumReason, reason],
  );
  return result.rows[0];
};

const isEmailSuppressed = async (_userId, email) => {
  // suppression_list is global (no user_id column) — check by email only
  const result = await query(
    `SELECT id FROM suppression_list
     WHERE email = $1
     LIMIT 1`,
    [email],
  );
  return result.rowCount > 0;
};

module.exports = {
  createBounceEvent,
  findByUserAndEmail,
  listByUser,
  getStats,
  addToSuppressionList,
  isEmailSuppressed,
};
