/**
 * Admin Plan Service
 * Plan management for admin control plane.
 */

const { query } = require('../../config/database');
const cache = require('../../services/cache.service');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

const listPlans = async () => {
  const result = await query(
    `SELECT p.*, (SELECT COUNT(*) FROM user_plans up WHERE up.plan_id = p.id)::int as user_count
     FROM plans p ORDER BY p.created_at ASC`,
  );
  return result.rows;
};

const assignPlan = async (userId, planId, adminIp) => {
  const user = await query('SELECT id, email FROM users WHERE id = $1', [userId]);
  if (!user.rows[0]) {throw new AppError('User not found.', 404, 'USER_NOT_FOUND');}

  const plan = await query('SELECT id, name, display_name FROM plans WHERE id = $1', [planId]);
  if (!plan.rows[0]) {throw new AppError('Plan not found.', 404, 'PLAN_NOT_FOUND');}

  const result = await query(
    `INSERT INTO user_plans (user_id, plan_id, plan_started_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       plan_id = $2, plan_started_at = NOW(), updated_at = NOW()
     RETURNING *`,
    [userId, planId],
  );

  await cache.invalidateUserPlanCache(userId);
  await auditService.logAction('plan.assign', 'user', userId, {
    email: user.rows[0].email, planName: plan.rows[0].name, planId,
  }, adminIp);

  return { user_plan: result.rows[0], plan: plan.rows[0] };
};

const extendPlan = async (userId, days, adminIp) => {
  if (!days || days < 1 || days > 365) {
    throw new AppError('Days must be between 1 and 365.', 400, 'VALIDATION_ERROR');
  }

  const user = await query('SELECT id, email FROM users WHERE id = $1', [userId]);
  if (!user.rows[0]) {throw new AppError('User not found.', 404, 'USER_NOT_FOUND');}

  const existing = await query(
    `SELECT up.*, p.name as plan_name FROM user_plans up
     JOIN plans p ON up.plan_id = p.id WHERE up.user_id = $1`, [userId],
  );
  if (!existing.rows[0]) {throw new AppError('User has no plan assigned.', 404, 'NO_PLAN');}

  // If plan_expires_at is NULL or in the past, extend from now; otherwise extend from current expiry
  const result = await query(
    `UPDATE user_plans SET
       plan_expires_at = COALESCE(
         CASE WHEN plan_expires_at > NOW() THEN plan_expires_at ELSE NOW() END,
         NOW()
       ) + ($2 || ' days')::interval,
       updated_at = NOW()
     WHERE user_id = $1
     RETURNING *`,
    [userId, days],
  );

  await cache.invalidateUserPlanCache(userId);
  await auditService.logAction('plan.extend', 'user', userId, {
    email: user.rows[0].email, planName: existing.rows[0].plan_name, days,
    newExpiry: result.rows[0].plan_expires_at,
  }, adminIp);

  return result.rows[0];
};

module.exports = { listPlans, assignPlan, extendPlan };
