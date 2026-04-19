/**
 * Mailbox Repository
 * DB access for mailboxes + mailbox_messages.
 */

const { query, getClient } = require('../config/database');

const MAILBOX_COLS = `
  id, domain_id, user_id, email, password_hash, display_name,
  quota_mb, used_bytes, daily_send_limit, monthly_send_limit,
  is_active, last_login_at, created_at, updated_at
`;

const MSG_COLS = `
  id, mailbox_id, email_log_id, message_id, folder, status,
  subject, body_text, body_html, from_email, to_email, cc_email,
  reply_to, raw_headers, attachments, size_bytes, is_read,
  received_at, created_at
`;

// ─── Mailboxes ─────────────────────────────────────────────────

const create = async ({
  domainId,
  userId,
  email,
  passwordHash,
  displayName,
  quotaMb = 1024,
  dailySendLimit,
  monthlySendLimit,
}) => {
  // Column defaults are enforced by the migration (1000 / 30000). When the
  // caller omits a limit we leave the column out of the INSERT so Postgres
  // applies its DEFAULT.
  const cols = ['domain_id', 'user_id', 'email', 'password_hash', 'display_name', 'quota_mb'];
  const vals = [domainId, userId, email, passwordHash, displayName || null, quotaMb];

  if (dailySendLimit !== undefined && dailySendLimit !== null) {
    cols.push('daily_send_limit');
    vals.push(dailySendLimit);
  }
  if (monthlySendLimit !== undefined && monthlySendLimit !== null) {
    cols.push('monthly_send_limit');
    vals.push(monthlySendLimit);
  }

  const placeholders = vals.map((_, i) => `$${i + 1}`).join(', ');
  const result = await query(
    `INSERT INTO mailboxes (${cols.join(', ')})
     VALUES (${placeholders})
     RETURNING ${MAILBOX_COLS}`,
    vals,
  );
  return result.rows[0];
};

const findById = async (id) => {
  const result = await query(
    `SELECT ${MAILBOX_COLS} FROM mailboxes WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const findByEmail = async (email) => {
  const result = await query(
    `SELECT ${MAILBOX_COLS} FROM mailboxes WHERE email = $1`,
    [email],
  );
  return result.rows[0] || null;
};

const findByEmailWithDomain = async (email) => {
  const result = await query(
    `SELECT m.*, d.domain_name, d.is_verified, d.id AS d_id
     FROM mailboxes m
     JOIN domains d ON d.id = m.domain_id
     WHERE m.email = $1`,
    [email],
  );
  return result.rows[0] || null;
};

const listByUser = async (userId) => {
  const result = await query(
    `SELECT m.${MAILBOX_COLS.replace(/\n\s*/g, ' ').trim().split(',').map(c => c.trim()).join(', m.')},
            d.domain_name
     FROM mailboxes m
     JOIN domains d ON d.id = m.domain_id
     WHERE m.user_id = $1
     ORDER BY m.created_at DESC`,
    [userId],
  );
  return result.rows;
};

const listByDomain = async (domainId, userId) => {
  const result = await query(
    `SELECT ${MAILBOX_COLS} FROM mailboxes
     WHERE domain_id = $1 AND user_id = $2
     ORDER BY email ASC`,
    [domainId, userId],
  );
  return result.rows;
};

const updatePasswordHash = async (id, passwordHash) => {
  const result = await query(
    `UPDATE mailboxes SET password_hash = $1, updated_at = NOW()
     WHERE id = $2 RETURNING ${MAILBOX_COLS}`,
    [passwordHash, id],
  );
  return result.rows[0] || null;
};

/**
 * Patch the per-mailbox send-limit caps. Accepts partial updates — pass
 * `null` to clear a specific limit back to the column default.
 */
const updateLimits = async (id, userId, { dailySendLimit, monthlySendLimit }) => {
  const clauses = [];
  const values = [];
  let idx = 1;

  if (dailySendLimit !== undefined) {
    clauses.push(`daily_send_limit = $${idx++}`);
    values.push(dailySendLimit);
  }
  if (monthlySendLimit !== undefined) {
    clauses.push(`monthly_send_limit = $${idx++}`);
    values.push(monthlySendLimit);
  }
  if (clauses.length === 0) {return findById(id);}

  clauses.push('updated_at = NOW()');
  values.push(id, userId);

  const result = await query(
    `UPDATE mailboxes SET ${clauses.join(', ')}
     WHERE id = $${idx++} AND user_id = $${idx}
     RETURNING ${MAILBOX_COLS}`,
    values,
  );
  return result.rows[0] || null;
};

const setActive = async (id, userId, isActive) => {
  const result = await query(
    `UPDATE mailboxes SET is_active = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3 RETURNING ${MAILBOX_COLS}`,
    [isActive, id, userId],
  );
  return result.rows[0] || null;
};

const remove = async (id, userId) => {
  const result = await query(
    'DELETE FROM mailboxes WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, userId],
  );
  return result.rowCount > 0;
};

const updateLastLogin = async (id) => {
  await query('UPDATE mailboxes SET last_login_at = NOW() WHERE id = $1', [id]);
};

// ─── Messages ─────────────────────────────────────────────────

/**
 * Create an inbound / outbound message row plus update mailbox quota in a
 * single transaction.
 *
 * `statementTimeoutMs` (optional): when set, the transaction installs a
 * Postgres-side `SET LOCAL statement_timeout` so a hung DB cancels the INSERT
 * server-side. Hung queries raise error code 57014 (query_canceled), which
 * the inbound LMTP pipeline translates into a `451 4.3.0` reply without
 * waiting for the server to notice — see inboundEmail.service.js.
 */
const createMessage = async (data, { statementTimeoutMs = null } = {}) => {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    if (statementTimeoutMs && statementTimeoutMs > 0) {
      // SET LOCAL is scoped to this transaction — no leak back into the pool.
      await client.query(`SET LOCAL statement_timeout = ${parseInt(statementTimeoutMs, 10)}`);
    }
    const result = await client.query(
      `INSERT INTO mailbox_messages (
         mailbox_id, email_log_id, message_id, folder, status, subject,
         body_text, body_html, from_email, to_email, cc_email, reply_to,
         raw_headers, attachments, size_bytes, received_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING ${MSG_COLS}`,
      [
        data.mailboxId,
        data.emailLogId || null,
        data.messageId || null,
        data.folder || 'inbox',
        data.status || 'received',
        data.subject || null,
        data.bodyText || null,
        data.bodyHtml || null,
        data.fromEmail,
        data.toEmail,
        data.ccEmail || null,
        data.replyTo || null,
        data.rawHeaders ? JSON.stringify(data.rawHeaders) : null,
        JSON.stringify(data.attachments || []),
        data.sizeBytes || 0,
        data.receivedAt || new Date(),
      ],
    );

    if (data.sizeBytes) {
      await client.query(
        'UPDATE mailboxes SET used_bytes = used_bytes + $1 WHERE id = $2',
        [data.sizeBytes, data.mailboxId],
      );
    }

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* client may be aborted */ }
    throw err;
  } finally {
    client.release();
  }
};

const listMessages = async (mailboxId, { folder = 'inbox', limit = 50, offset = 0, search } = {}) => {
  const conditions = ['mailbox_id = $1', 'folder = $2'];
  const values = [mailboxId, folder];
  let idx = 3;

  if (search) {
    conditions.push(`(subject ILIKE $${idx} OR from_email ILIKE $${idx} OR body_text ILIKE $${idx})`);
    values.push(`%${search}%`);
    idx += 1;
  }

  const countResult = await query(
    `SELECT COUNT(*) AS total FROM mailbox_messages WHERE ${conditions.join(' AND ')}`,
    values,
  );

  const result = await query(
    `SELECT id, mailbox_id, email_log_id, message_id, folder, status, subject,
            from_email, to_email, cc_email, reply_to, size_bytes, is_read,
            received_at, created_at
     FROM mailbox_messages
     WHERE ${conditions.join(' AND ')}
     ORDER BY COALESCE(received_at, created_at) DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    [...values, limit, offset],
  );

  return {
    messages: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

const getMessage = async (id, mailboxId) => {
  const result = await query(
    `SELECT ${MSG_COLS} FROM mailbox_messages WHERE id = $1 AND mailbox_id = $2`,
    [id, mailboxId],
  );
  return result.rows[0] || null;
};

/**
 * Sync a Sent-folder row's status to mirror the email_logs lifecycle.
 *
 * Called by the email worker after a terminal outcome:
 *   status='sent'  + messageId → final provider Message-ID
 *   status='failed'              → send aborted (permanent / preflight / exhausted)
 *
 * Keyed on email_log_id so the worker only needs the log id, not the
 * mailbox_messages uuid.
 */
const setStatusByEmailLogId = async (emailLogId, { status, messageId = null } = {}) => {
  if (!emailLogId || !status) {return null;}
  const result = await query(
    `UPDATE mailbox_messages
     SET status = $1,
         message_id = COALESCE($2, message_id)
     WHERE email_log_id = $3
     RETURNING ${MSG_COLS}`,
    [status, messageId, emailLogId],
  );
  return result.rows[0] || null;
};

/**
 * Replace the JSONB attachments array on a message. Used by the inbound
 * LMTP pipeline once S3 uploads complete (so S3 keys are persisted alongside
 * the original attachment metadata).
 */
const updateAttachments = async (id, mailboxId, attachments) => {
  const result = await query(
    `UPDATE mailbox_messages
     SET attachments = $1::jsonb
     WHERE id = $2 AND mailbox_id = $3
     RETURNING ${MSG_COLS}`,
    [JSON.stringify(attachments || []), id, mailboxId],
  );
  return result.rows[0] || null;
};

const markRead = async (id, mailboxId, isRead = true) => {
  const result = await query(
    `UPDATE mailbox_messages SET is_read = $1
     WHERE id = $2 AND mailbox_id = $3
     RETURNING ${MSG_COLS}`,
    [isRead, id, mailboxId],
  );
  return result.rows[0] || null;
};

const moveToFolder = async (id, mailboxId, folder) => {
  const result = await query(
    `UPDATE mailbox_messages SET folder = $1
     WHERE id = $2 AND mailbox_id = $3
     RETURNING ${MSG_COLS}`,
    [folder, id, mailboxId],
  );
  return result.rows[0] || null;
};

const deleteMessage = async (id, mailboxId) => {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'DELETE FROM mailbox_messages WHERE id = $1 AND mailbox_id = $2 RETURNING size_bytes',
      [id, mailboxId],
    );
    if (result.rowCount > 0 && result.rows[0].size_bytes) {
      await client.query(
        'UPDATE mailboxes SET used_bytes = GREATEST(0, used_bytes - $1) WHERE id = $2',
        [result.rows[0].size_bytes, mailboxId],
      );
    }
    await client.query('COMMIT');
    return result.rowCount > 0;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

module.exports = {
  create,
  findById,
  findByEmail,
  findByEmailWithDomain,
  listByUser,
  listByDomain,
  updatePasswordHash,
  updateLimits,
  setActive,
  remove,
  updateLastLogin,
  createMessage,
  setStatusByEmailLogId,
  updateAttachments,
  listMessages,
  getMessage,
  markRead,
  moveToFolder,
  deleteMessage,
};
