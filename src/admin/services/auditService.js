/**
 * Admin Audit Service
 * Logs every admin action to admin_audit_logs table + structured JSON logs.
 * Enhanced with admin identity tracking (admin_user_id, auth_method).
 */

const { query } = require('../../config/database');
const logger = require('../../utils/logger');

/**
 * Log an admin action.
 * @param {string} action - Action identifier (e.g. 'user.suspend')
 * @param {string} targetType - Entity type ('user', 'domain', 'api_key', 'plan', 'system')
 * @param {string|null} targetId - UUID of the affected entity
 * @param {object} details - Additional context
 * @param {string} adminIp - Source IP
 * @param {string|null} adminUserId - Admin user UUID (null for legacy secret)
 * @param {string} authMethod - 'jwt' or 'secret'
 */
const logAction = async (action, targetType, targetId, details, adminIp, adminUserId = null, authMethod = 'secret') => {
  logger.info('Admin action', {
    action, targetType, targetId, details, adminIp, adminUserId, authMethod,
  });

  try {
    await query(
      `INSERT INTO admin_audit_logs (action, admin_ip, target_type, target_id, details, admin_user_id, auth_method)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [action, adminIp, targetType, targetId, details ? JSON.stringify(details) : '{}', adminUserId, authMethod],
    );
  } catch (err) {
    logger.error('Failed to persist admin audit log', {
      action, targetType, targetId, error: err.message,
    });
  }
};

/**
 * Get recent admin audit logs
 */
const getAuditLogs = async ({ limit = 50, offset = 0, action, targetType } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (action) {
    conditions.push(`a.action = $${paramIndex}`);
    values.push(action);
    paramIndex++;
  }

  if (targetType) {
    conditions.push(`a.target_type = $${paramIndex}`);
    values.push(targetType);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM admin_audit_logs a ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT a.*, au.email as admin_email
     FROM admin_audit_logs a
     LEFT JOIN admin_users au ON a.admin_user_id = au.id
     ${whereClause}
     ORDER BY a.created_at DESC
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

module.exports = { logAction, getAuditLogs };
