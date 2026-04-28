/**
 * Admin Mailbox Service
 * View and manage mailboxes across all users.
 */

const { query } = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

const listMailboxes = async ({ limit = 50, offset = 0, search, userId }) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (search) {
    conditions.push(`(m.email ILIKE $${idx} OR m.username ILIKE $${idx})`);
    params.push(`%${search}%`);
    idx++;
  }
  if (userId) {
    conditions.push(`m.user_id = $${idx}`);
    params.push(userId);
    idx++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) FROM mailboxes m ${where}`,
    params,
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT m.*, u.email as owner_email, u.name as owner_name, d.domain as domain_name
     FROM mailboxes m
     LEFT JOIN users u ON u.id = m.user_id
     LEFT JOIN domains d ON d.id = m.domain_id
     ${where}
     ORDER BY m.created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    params,
  );

  return {
    mailboxes: result.rows,
    total: parseInt(countResult.rows[0].count, 10),
    limit,
    offset,
  };
};

const getMailbox = async (id) => {
  const result = await query(
    `SELECT m.*, u.email as owner_email, u.name as owner_name, d.domain as domain_name
     FROM mailboxes m
     LEFT JOIN users u ON u.id = m.user_id
     LEFT JOIN domains d ON d.id = m.domain_id
     WHERE m.id = $1`,
    [id],
  );
  if (result.rowCount === 0) {
    throw new AppError('Mailbox not found.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

const suspendMailbox = async (id) => {
  const result = await query(
    'UPDATE mailboxes SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING *',
    [id],
  );
  if (result.rowCount === 0) {
    throw new AppError('Mailbox not found.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

const activateMailbox = async (id) => {
  const result = await query(
    'UPDATE mailboxes SET is_active = true, updated_at = NOW() WHERE id = $1 RETURNING *',
    [id],
  );
  if (result.rowCount === 0) {
    throw new AppError('Mailbox not found.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

module.exports = { listMailboxes, getMailbox, suspendMailbox, activateMailbox };
