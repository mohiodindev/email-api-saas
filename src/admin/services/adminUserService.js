/**
 * Admin User Service
 * User management operations for admin control plane.
 */

const { query } = require('../../config/database');
const cache = require('../../services/cache.service');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List all users with pagination and filters
 */
const listUsers = async ({ limit = 50, offset = 0, status, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (status === 'active') {
    conditions.push('u.is_active = true');
  } else if (status === 'suspended') {
    conditions.push('u.is_active = false');
  }

  if (search) {
    conditions.push(`(u.email ILIKE $${paramIndex} OR u.name ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM users u ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT u.id, u.name, u.email, u.email_verified, u.is_active,
            u.last_login_at, u.created_at,
            p.name as plan_name, p.display_name as plan_display_name,
            up.plan_expires_at
     FROM users u
     LEFT JOIN user_plans up ON u.id = up.user_id
     LEFT JOIN plans p ON up.plan_id = p.id
     ${whereClause}
     ORDER BY u.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    users: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get full user details including plan, domain count, and email stats
 */
const getUserById = async (userId) => {
  const userResult = await query(
    `SELECT u.id, u.name, u.email, u.email_verified, u.is_active,
            u.last_login_at, u.created_at, u.updated_at
     FROM users u
     WHERE u.id = $1`,
    [userId],
  );

  const user = userResult.rows[0];
  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  // Get plan details
  const planResult = await query(
    `SELECT up.*, p.name as plan_name, p.display_name, p.daily_email_limit,
            p.monthly_email_limit, p.rate_limit_per_second, p.domain_limit,
            p.api_key_limit
     FROM user_plans up
     JOIN plans p ON up.plan_id = p.id
     WHERE up.user_id = $1`,
    [userId],
  );

  // Get counts
  const domainCount = await query(
    'SELECT COUNT(*) as count FROM domains WHERE user_id = $1 AND is_active = true',
    [userId],
  );

  const apiKeyCount = await query(
    'SELECT COUNT(*) as count FROM api_keys WHERE user_id = $1 AND status = \'active\'',
    [userId],
  );

  const emailStats = await query(
    `SELECT
       COUNT(*)::int as total,
       COUNT(*) FILTER (WHERE status = 'sent')::int as sent,
       COUNT(*) FILTER (WHERE status = 'delivered')::int as delivered,
       COUNT(*) FILTER (WHERE status = 'bounced')::int as bounced,
       COUNT(*) FILTER (WHERE status = 'failed')::int as failed,
       COUNT(*) FILTER (WHERE status = 'queued')::int as queued
     FROM email_logs
     WHERE user_id = $1`,
    [userId],
  );

  return {
    ...user,
    plan: planResult.rows[0] || null,
    domain_count: parseInt(domainCount.rows[0].count, 10),
    api_key_count: parseInt(apiKeyCount.rows[0].count, 10),
    email_stats: emailStats.rows[0] || null,
  };
};

/**
 * Suspend a user (set is_active = false)
 */
const suspendUser = async (userId, adminIp) => {
  const result = await query(
    `UPDATE users SET is_active = false, updated_at = NOW()
     WHERE id = $1 AND is_active = true
     RETURNING id, name, email, is_active`,
    [userId],
  );

  if (!result.rows[0]) {
    throw new AppError('User not found or already suspended.', 404, 'USER_NOT_FOUND');
  }

  // Invalidate cached plan data
  await cache.invalidateUserPlanCache(userId);

  await auditService.logAction('user.suspend', 'user', userId, {
    email: result.rows[0].email,
  }, adminIp);

  return result.rows[0];
};

/**
 * Activate a user (set is_active = true)
 */
const activateUser = async (userId, adminIp) => {
  const result = await query(
    `UPDATE users SET is_active = true, updated_at = NOW()
     WHERE id = $1 AND is_active = false
     RETURNING id, name, email, is_active`,
    [userId],
  );

  if (!result.rows[0]) {
    throw new AppError('User not found or already active.', 404, 'USER_NOT_FOUND');
  }

  await auditService.logAction('user.activate', 'user', userId, {
    email: result.rows[0].email,
  }, adminIp);

  return result.rows[0];
};

/**
 * Change a user's plan
 */
const changePlan = async (userId, planId, adminIp) => {
  // Verify user exists
  const user = await query('SELECT id, email FROM users WHERE id = $1', [userId]);
  if (!user.rows[0]) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  // Verify plan exists
  const plan = await query('SELECT id, name, display_name FROM plans WHERE id = $1', [planId]);
  if (!plan.rows[0]) {
    throw new AppError('Plan not found.', 404, 'PLAN_NOT_FOUND');
  }

  // Upsert user plan
  const result = await query(
    `INSERT INTO user_plans (user_id, plan_id, plan_started_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       plan_id = $2,
       plan_started_at = NOW(),
       updated_at = NOW()
     RETURNING *`,
    [userId, planId],
  );

  // Invalidate cache
  await cache.invalidateUserPlanCache(userId);

  await auditService.logAction('user.change_plan', 'user', userId, {
    email: user.rows[0].email,
    newPlan: plan.rows[0].name,
    newPlanId: planId,
  }, adminIp);

  return {
    user_plan: result.rows[0],
    plan: plan.rows[0],
  };
};

module.exports = {
  listUsers,
  getUserById,
  suspendUser,
  activateUser,
  changePlan,
};
