/**
 * Admin Suppression List Service
 * View/manage global suppression list (bounce, complaint, manual, unsubscribe).
 */

const { query } = require('../../config/database');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List suppressed emails with pagination and filters
 */
const listSuppressions = async ({ limit = 50, offset = 0, reason, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (reason) {
    conditions.push(`s.reason = $${paramIndex}`);
    values.push(reason);
    paramIndex++;
  }

  if (search) {
    conditions.push(`s.email ILIKE $${paramIndex}`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM suppression_list s ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT s.id, s.email, s.reason, s.source, s.created_at
     FROM suppression_list s
     ${whereClause}
     ORDER BY s.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    suppressions: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get a single suppression entry by ID
 */
const getSuppressionById = async (id) => {
  const result = await query(
    'SELECT id, email, reason, source, created_at FROM suppression_list WHERE id = $1',
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Suppression entry not found.', 404, 'SUPPRESSION_NOT_FOUND');
  }

  return result.rows[0];
};

/**
 * Add an email to the suppression list (manual suppression)
 */
const addSuppression = async ({ email, reason = 'manual', source = 'admin' }, adminIp) => {
  const existing = await query(
    'SELECT id FROM suppression_list WHERE email = $1',
    [email],
  );

  if (existing.rows[0]) {
    throw new AppError('Email is already suppressed.', 409, 'ALREADY_SUPPRESSED');
  }

  const result = await query(
    `INSERT INTO suppression_list (email, reason, source)
     VALUES ($1, $2, $3)
     RETURNING id, email, reason, source, created_at`,
    [email, reason, source],
  );

  await auditService.logAction('suppression.add', 'suppression', result.rows[0].id, {
    email, reason, source,
  }, adminIp);

  return result.rows[0];
};

/**
 * Remove an email from the suppression list (unsuppress)
 */
const removeSuppression = async (id, adminIp) => {
  const result = await query(
    'DELETE FROM suppression_list WHERE id = $1 RETURNING id, email, reason',
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Suppression entry not found.', 404, 'SUPPRESSION_NOT_FOUND');
  }

  await auditService.logAction('suppression.remove', 'suppression', id, {
    email: result.rows[0].email,
    reason: result.rows[0].reason,
  }, adminIp);

  return result.rows[0];
};

/**
 * Bulk remove suppressions by IDs
 */
const bulkRemove = async (ids, adminIp) => {
  if (!ids || ids.length === 0) {
    throw new AppError('No IDs provided.', 400, 'VALIDATION_ERROR');
  }

  const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
  const result = await query(
    `DELETE FROM suppression_list WHERE id IN (${placeholders}) RETURNING id, email`,
    ids,
  );

  await auditService.logAction('suppression.bulk_remove', 'suppression', null, {
    count: result.rowCount,
    emails: result.rows.map(r => r.email),
  }, adminIp);

  return { removed: result.rowCount };
};

module.exports = { listSuppressions, getSuppressionById, addSuppression, removeSuppression, bulkRemove };
