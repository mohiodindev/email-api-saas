/**
 * Admin Provider Service
 * View/manage email providers (SendGrid, Mailgun, SES configs) and domain mappings.
 */

const { query } = require('../../config/database');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List all providers with pagination and filters
 */
const listProviders = async ({ limit = 50, offset = 0, type, status, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (type) {
    conditions.push(`p.type = $${paramIndex}`);
    values.push(type);
    paramIndex++;
  }

  if (status === 'active') {
    conditions.push('p.is_active = true');
  } else if (status === 'inactive') {
    conditions.push('p.is_active = false');
  }

  if (search) {
    conditions.push(`p.name ILIKE $${paramIndex}`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM providers p ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT p.id, p.name, p.type, p.smtp_host, p.smtp_port, p.smtp_user,
            p.encryption, p.weight, p.is_active, p.max_connections,
            p.failure_count, p.last_failure_at, p.last_success_at,
            p.created_at, p.updated_at,
            (SELECT COUNT(*)::int FROM provider_domains pd WHERE pd.provider_id = p.id) as domain_count
     FROM providers p
     ${whereClause}
     ORDER BY p.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    providers: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get provider details by ID with domain mappings
 */
const getProviderById = async (id) => {
  const result = await query(
    `SELECT p.id, p.name, p.type, p.smtp_host, p.smtp_port, p.smtp_user,
            p.encryption, p.weight, p.is_active, p.max_connections,
            p.failure_count, p.last_failure_at, p.last_success_at,
            p.created_at, p.updated_at
     FROM providers p
     WHERE p.id = $1`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Provider not found.', 404, 'PROVIDER_NOT_FOUND');
  }

  const domains = await query(
    `SELECT pd.id, pd.domain_id, pd.priority, pd.created_at,
            d.domain_name, d.is_verified, d.is_active,
            u.email as user_email
     FROM provider_domains pd
     JOIN domains d ON pd.domain_id = d.id
     JOIN users u ON d.user_id = u.id
     WHERE pd.provider_id = $1
     ORDER BY pd.priority ASC`,
    [id],
  );

  return {
    ...result.rows[0],
    domains: domains.rows,
  };
};

/**
 * Suspend a provider (set is_active = false)
 */
const suspendProvider = async (id, adminIp) => {
  const result = await query(
    `UPDATE providers SET is_active = false, updated_at = NOW()
     WHERE id = $1 AND is_active = true
     RETURNING id, name, type, is_active`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Provider not found or already suspended.', 404, 'PROVIDER_NOT_FOUND');
  }

  await auditService.logAction('provider.suspend', 'provider', id, {
    name: result.rows[0].name, type: result.rows[0].type,
  }, adminIp);

  return result.rows[0];
};

/**
 * Activate a provider (set is_active = true)
 */
const activateProvider = async (id, adminIp) => {
  const result = await query(
    `UPDATE providers SET is_active = true, updated_at = NOW()
     WHERE id = $1 AND is_active = false
     RETURNING id, name, type, is_active`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Provider not found or already active.', 404, 'PROVIDER_NOT_FOUND');
  }

  await auditService.logAction('provider.activate', 'provider', id, {
    name: result.rows[0].name, type: result.rows[0].type,
  }, adminIp);

  return result.rows[0];
};

/**
 * Reset provider failure count
 */
const resetFailures = async (id, adminIp) => {
  const result = await query(
    `UPDATE providers SET failure_count = 0, last_failure_at = NULL, updated_at = NOW()
     WHERE id = $1
     RETURNING id, name, failure_count`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Provider not found.', 404, 'PROVIDER_NOT_FOUND');
  }

  await auditService.logAction('provider.reset_failures', 'provider', id, {
    name: result.rows[0].name,
  }, adminIp);

  return result.rows[0];
};

module.exports = {
  listProviders, getProviderById,
  suspendProvider, activateProvider, resetFailures,
};
