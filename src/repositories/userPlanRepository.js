/**
 * User Plan Repository
 * Database queries for the user_plans table
 */

const { query } = require('../config/database');
const cache = require('../services/cache.service');

/**
 * Assign a plan to a user (used during registration for trial plan)
 */
const assignPlan = async (userId, planId) => {
  const result = await query(
    `INSERT INTO user_plans (user_id, plan_id)
     VALUES ($1, $2)
     RETURNING *`,
    [userId, planId],
  );
  return result.rows[0];
};

/**
 * Get the trial plan ID
 */
const getTrialPlan = async () => {
  const result = await query(
    'SELECT id FROM plans WHERE name = $1',
    ['trial'],
  );
  return result.rows[0] || null;
};

/**
 * Get user's current plan with plan details
 */
const getUserPlan = async (userId) => {
  // Check cache first
  const cached = await cache.getUserPlanCache(userId);
  if (cached) {
    return cached;
  }

  const result = await query(
    `SELECT up.*, p.name as plan_name, p.display_name, p.daily_email_limit,
            p.monthly_email_limit, p.rate_limit_per_second, p.domain_limit,
            p.api_key_limit, p.max_recipients_per_email, p.log_retention_days
     FROM user_plans up
     JOIN plans p ON up.plan_id = p.id
     WHERE up.user_id = $1`,
    [userId],
  );
  const plan = result.rows[0] || null;
  if (plan) {
    await cache.setUserPlanCache(userId, plan);
  }
  return plan;
};

/**
 * Upgrade/change a user's plan (invalidates cache)
 */
const updatePlan = async (userId, newPlanId) => {
  const result = await query(
    'UPDATE user_plans SET plan_id = $1 WHERE user_id = $2 RETURNING *',
    [newPlanId, userId],
  );
  // Invalidate cache so new plan limits take effect immediately
  await cache.invalidateUserPlanCache(userId);
  return result.rows[0] || null;
};

module.exports = {
  assignPlan,
  getTrialPlan,
  getUserPlan,
  updatePlan,
};
