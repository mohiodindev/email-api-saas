/**
 * Admin Email Observability Service
 * Read-only access to all email logs across the system.
 */

const { query } = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List email logs with admin-level filters (across all users)
 */
const listEmails = async ({ limit = 50, offset = 0, status, domainId, userId } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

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

  if (userId) {
    conditions.push(`el.user_id = $${paramIndex}`);
    values.push(userId);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM email_logs el ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT el.id, el.user_id, el.domain_id, el.api_key_id,
            el.from_email, el.to_email, el.subject, el.status,
            el.message_id, el.smtp_response, el.error_message,
            el.sent_at, el.delivered_at, el.bounced_at, el.created_at,
            d.domain_name,
            u.email as user_email
     FROM email_logs el
     JOIN domains d ON el.domain_id = d.id
     JOIN users u ON el.user_id = u.id
     ${whereClause}
     ORDER BY el.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    emails: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get a single email log by ID (full details)
 */
const getEmailById = async (emailId) => {
  const result = await query(
    `SELECT el.*, d.domain_name, u.email as user_email, u.name as user_name
     FROM email_logs el
     JOIN domains d ON el.domain_id = d.id
     JOIN users u ON el.user_id = u.id
     WHERE el.id = $1`,
    [emailId],
  );

  if (!result.rows[0]) {
    throw new AppError('Email log not found.', 404, 'EMAIL_NOT_FOUND');
  }

  return result.rows[0];
};

module.exports = { listEmails, getEmailById };
