/**
 * Admin Mailbox Service
 * View/manage mailboxes across all users.
 */

const { query } = require('../../config/database');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List all mailboxes with pagination and filters
 */
const listMailboxes = async ({ limit = 50, offset = 0, userId, domainId, status, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (userId) {
    conditions.push(`m.user_id = $${paramIndex}`);
    values.push(userId);
    paramIndex++;
  }

  if (domainId) {
    conditions.push(`m.domain_id = $${paramIndex}`);
    values.push(domainId);
    paramIndex++;
  }

  if (status === 'active') {
    conditions.push('m.is_active = true');
  } else if (status === 'inactive') {
    conditions.push('m.is_active = false');
  }

  if (search) {
    conditions.push(`(m.email ILIKE $${paramIndex} OR m.display_name ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM mailboxes m ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT m.id, m.email, m.display_name, m.domain_id, m.user_id,
            m.quota_mb, m.used_bytes, m.is_active, m.last_login_at,
            m.created_at, m.updated_at,
            u.email as user_email, u.name as user_name,
            d.domain_name
     FROM mailboxes m
     JOIN users u ON m.user_id = u.id
     JOIN domains d ON m.domain_id = d.id
     ${whereClause}
     ORDER BY m.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    mailboxes: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get mailbox details by ID
 */
const getMailboxById = async (id) => {
  const result = await query(
    `SELECT m.*, u.email as user_email, u.name as user_name,
            d.domain_name
     FROM mailboxes m
     JOIN users u ON m.user_id = u.id
     JOIN domains d ON m.domain_id = d.id
     WHERE m.id = $1`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
  }

  const messageStats = await query(
    `SELECT
       COUNT(*)::int as total_messages,
       COUNT(*) FILTER (WHERE folder = 'inbox')::int as inbox,
       COUNT(*) FILTER (WHERE folder = 'sent')::int as sent,
       COUNT(*) FILTER (WHERE folder = 'drafts')::int as drafts,
       COUNT(*) FILTER (WHERE folder = 'trash')::int as trash,
       COUNT(*) FILTER (WHERE folder = 'spam')::int as spam
     FROM mailbox_messages
     WHERE mailbox_id = $1`,
    [id],
  );

  return {
    ...result.rows[0],
    message_stats: messageStats.rows[0],
  };
};

/**
 * Suspend a mailbox
 */
const suspendMailbox = async (id, adminIp) => {
  const result = await query(
    `UPDATE mailboxes SET is_active = false, updated_at = NOW()
     WHERE id = $1 AND is_active = true
     RETURNING id, email, is_active`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Mailbox not found or already suspended.', 404, 'MAILBOX_NOT_FOUND');
  }

  await auditService.logAction('mailbox.suspend', 'mailbox', id, {
    email: result.rows[0].email,
  }, adminIp);

  return result.rows[0];
};

/**
 * Activate a mailbox
 */
const activateMailbox = async (id, adminIp) => {
  const result = await query(
    `UPDATE mailboxes SET is_active = true, updated_at = NOW()
     WHERE id = $1 AND is_active = false
     RETURNING id, email, is_active`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Mailbox not found or already active.', 404, 'MAILBOX_NOT_FOUND');
  }

  await auditService.logAction('mailbox.activate', 'mailbox', id, {
    email: result.rows[0].email,
  }, adminIp);

  return result.rows[0];
};

/**
 * Update mailbox quota
 */
const updateQuota = async (id, quotaMb, adminIp) => {
  const result = await query(
    `UPDATE mailboxes SET quota_mb = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING id, email, quota_mb`,
    [id, quotaMb],
  );

  if (!result.rows[0]) {
    throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
  }

  await auditService.logAction('mailbox.update_quota', 'mailbox', id, {
    email: result.rows[0].email, quotaMb,
  }, adminIp);

  return result.rows[0];
};

module.exports = {
  listMailboxes, getMailboxById,
  suspendMailbox, activateMailbox, updateQuota,
};
