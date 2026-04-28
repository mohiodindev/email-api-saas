/**
 * Admin Suppression List Service
 * Manage global suppression list (view, add, remove entries).
 */

const { query } = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

const listSuppressions = async ({ limit = 50, offset = 0, reason, search }) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (reason) {
    conditions.push(`reason = $${idx}::suppression_reason`);
    params.push(reason);
    idx++;
  }
  if (search) {
    conditions.push(`email ILIKE $${idx}`);
    params.push(`%${search}%`);
    idx++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) FROM suppression_list ${where}`,
    params,
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT * FROM suppression_list ${where}
     ORDER BY created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    params,
  );

  return {
    suppressions: result.rows,
    total: parseInt(countResult.rows[0].count, 10),
    limit,
    offset,
  };
};

const addSuppression = async (email, reason, source) => {
  const enumReason = reason || 'manual';
  const result = await query(
    `INSERT INTO suppression_list (email, reason, source)
     VALUES ($1, $2::suppression_reason, $3)
     ON CONFLICT (email) DO UPDATE SET reason = $2::suppression_reason, source = $3
     RETURNING *`,
    [email, enumReason, source || 'admin'],
  );
  return result.rows[0];
};

const removeSuppression = async (id) => {
  const result = await query(
    'DELETE FROM suppression_list WHERE id = $1 RETURNING *',
    [id],
  );
  if (result.rowCount === 0) {
    throw new AppError('Suppression entry not found.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

const removeByEmail = async (email) => {
  const result = await query(
    'DELETE FROM suppression_list WHERE email = $1 RETURNING *',
    [email],
  );
  if (result.rowCount === 0) {
    throw new AppError('Email not found in suppression list.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

module.exports = { listSuppressions, addSuppression, removeSuppression, removeByEmail };
