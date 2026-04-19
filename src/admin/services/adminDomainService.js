/**
 * Admin Domain Service
 * Domain management operations for admin control plane.
 */

const { query } = require('../../config/database');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List all domains across all users
 */
const listDomains = async ({ limit = 50, offset = 0, userId, status } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (userId) {
    conditions.push(`d.user_id = $${paramIndex}`);
    values.push(userId);
    paramIndex++;
  }

  if (status === 'active') {
    conditions.push('d.is_active = true');
  } else if (status === 'suspended') {
    conditions.push('d.is_active = false');
  } else if (status === 'verified') {
    conditions.push('d.is_verified = true');
  } else if (status === 'unverified') {
    conditions.push('d.is_verified = false');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM domains d ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT d.*, u.email as user_email, u.name as user_name
     FROM domains d
     JOIN users u ON d.user_id = u.id
     ${whereClause}
     ORDER BY d.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    domains: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Force-verify a domain (bypass DNS checks)
 */
const forceVerify = async (domainId, adminIp) => {
  const result = await query(
    `UPDATE domains SET
       is_verified = true,
       verification_status = 'verified',
       verified_at = NOW(),
       spf_status = 'valid',
       dkim_status = 'valid',
       dmarc_status = 'valid',
       updated_at = NOW()
     WHERE id = $1
     RETURNING id, domain_name, user_id, is_verified, verification_status`,
    [domainId],
  );

  if (!result.rows[0]) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }

  await auditService.logAction('domain.force_verify', 'domain', domainId, {
    domainName: result.rows[0].domain_name,
    userId: result.rows[0].user_id,
  }, adminIp);

  return result.rows[0];
};

/**
 * Suspend a domain (set is_active = false)
 */
const suspendDomain = async (domainId, adminIp) => {
  const result = await query(
    `UPDATE domains SET is_active = false, updated_at = NOW()
     WHERE id = $1 AND is_active = true
     RETURNING id, domain_name, user_id, is_active`,
    [domainId],
  );

  if (!result.rows[0]) {
    throw new AppError('Domain not found or already suspended.', 404, 'DOMAIN_NOT_FOUND');
  }

  await auditService.logAction('domain.suspend', 'domain', domainId, {
    domainName: result.rows[0].domain_name,
    userId: result.rows[0].user_id,
  }, adminIp);

  return result.rows[0];
};

module.exports = { listDomains, forceVerify, suspendDomain };
