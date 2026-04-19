/**
 * Email Log Repository
 * Database queries for the email_logs table
 */

const { query } = require('../config/database');

const create = async ({ userId, domainId, apiKeyId, mailboxId, fromEmail, toEmail, subject }) => {
  const result = await query(
    `INSERT INTO email_logs (user_id, domain_id, api_key_id, mailbox_id, from_email, to_email, subject)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, user_id, domain_id, api_key_id, mailbox_id, from_email, to_email, subject, status, created_at`,
    [userId, domainId, apiKeyId, mailboxId || null, fromEmail, toEmail, subject],
  );
  return result.rows[0];
};

const updateStatus = async (id, { status, smtpResponse, errorMessage, messageId }) => {
  const timestampField = {
    sent: 'sent_at',
    delivered: 'delivered_at',
    bounced: 'bounced_at',
  }[status];

  const setClause = [
    'status = $1',
    'smtp_response = $2',
    'error_message = $3',
    'message_id = $4',
  ];

  const values = [status, smtpResponse || null, errorMessage || null, messageId || null];

  if (timestampField) {
    setClause.push(`${timestampField} = NOW()`);
  }

  const result = await query(
    `UPDATE email_logs SET ${setClause.join(', ')} WHERE id = $5
     RETURNING *`,
    [...values, id],
  );
  return result.rows[0] || null;
};

const findById = async (id) => {
  const result = await query(
    `SELECT el.*, d.domain_name
     FROM email_logs el
     JOIN domains d ON el.domain_id = d.id
     WHERE el.id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const findByIdAndUserId = async (id, userId) => {
  const result = await query(
    `SELECT el.*, d.domain_name
     FROM email_logs el
     JOIN domains d ON el.domain_id = d.id
     WHERE el.id = $1 AND el.user_id = $2`,
    [id, userId],
  );
  return result.rows[0] || null;
};

const findAllByUserId = async (userId, { limit = 50, offset = 0, status, domainId } = {}) => {
  const conditions = ['el.user_id = $1'];
  const values = [userId];
  let paramIndex = 2;

  if (status) {
    conditions.push(`el.status = $${paramIndex}`);
    values.push(status);
    paramIndex++;
  }

  if (domainId) {
    conditions.push(`el.domain_id = $${paramIndex}`);
    values.push(domainId);
    paramIndex++;
  }

  const whereClause = conditions.join(' AND ');

  const countResult = await query(
    `SELECT COUNT(*) as total FROM email_logs el WHERE ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT el.id, el.from_email, el.to_email, el.subject, el.status,
            el.message_id, el.sent_at, el.delivered_at, el.bounced_at, el.created_at,
            d.domain_name
     FROM email_logs el
     JOIN domains d ON el.domain_id = d.id
     WHERE ${whereClause}
     ORDER BY el.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    logs: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

const getDailyCount = async (userId) => {
  const result = await query(
    `SELECT COUNT(*) as count FROM email_logs
     WHERE user_id = $1 AND created_at >= CURRENT_DATE`,
    [userId],
  );
  return parseInt(result.rows[0].count, 10);
};

const getMonthlyCount = async (userId) => {
  const result = await query(
    `SELECT COUNT(*) as count FROM email_logs
     WHERE user_id = $1 AND created_at >= date_trunc('month', CURRENT_DATE)`,
    [userId],
  );
  return parseInt(result.rows[0].count, 10);
};

/**
 * Create email_recipients entries for per-recipient tracking
 */
const createRecipients = async (emailLogId, recipients) => {
  if (!recipients || recipients.length === 0) {return [];}

  const values = [];
  const placeholders = [];
  let paramIndex = 1;

  for (const email of recipients) {
    placeholders.push(`($${paramIndex}, $${paramIndex + 1})`);
    values.push(emailLogId, email.toLowerCase());
    paramIndex += 2;
  }

  const result = await query(
    `INSERT INTO email_recipients (email_log_id, email)
     VALUES ${placeholders.join(', ')}
     RETURNING id, email_log_id, email, status`,
    values,
  );
  return result.rows;
};

/**
 * Update recipient status after send/bounce
 */
const updateRecipientStatus = async (emailLogId, email, { status, errorMessage }) => {
  const timestampField = {
    delivered: 'delivered_at',
    bounced: 'bounced_at',
  }[status];

  const setClauses = ['status = $1'];
  const vals = [status];
  let idx = 2;

  if (errorMessage) {
    setClauses.push(`error_message = $${idx}`);
    vals.push(errorMessage);
    idx++;
  }

  if (timestampField) {
    setClauses.push(`${timestampField} = NOW()`);
  }

  const result = await query(
    `UPDATE email_recipients SET ${setClauses.join(', ')}
     WHERE email_log_id = $${idx} AND email = $${idx + 1}
     RETURNING *`,
    [...vals, emailLogId, email.toLowerCase()],
  );
  return result.rows[0] || null;
};

module.exports = {
  create,
  createRecipients,
  updateStatus,
  updateRecipientStatus,
  findById,
  findByIdAndUserId,
  findAllByUserId,
  getDailyCount,
  getMonthlyCount,
};
