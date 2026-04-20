/**
 * Admin Billing Service
 * View subscriptions, invoices, and usage across all users.
 */

const { query } = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List all subscriptions with pagination and filters
 */
const listSubscriptions = async ({ limit = 50, offset = 0, status, userId, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (status) {
    conditions.push(`s.status = $${paramIndex}`);
    values.push(status);
    paramIndex++;
  }

  if (userId) {
    conditions.push(`s.user_id = $${paramIndex}`);
    values.push(userId);
    paramIndex++;
  }

  if (search) {
    conditions.push(`(u.email ILIKE $${paramIndex} OR s.stripe_subscription_id ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM subscriptions s JOIN users u ON s.user_id = u.id ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT s.id, s.user_id, s.stripe_subscription_id, s.stripe_price_id,
            s.plan_id, s.status, s.current_period_start, s.current_period_end,
            s.cancel_at, s.canceled_at, s.created_at, s.updated_at,
            u.email as user_email, u.name as user_name,
            p.name as plan_name, p.display_name as plan_display_name
     FROM subscriptions s
     JOIN users u ON s.user_id = u.id
     LEFT JOIN plans p ON s.plan_id = p.id
     ${whereClause}
     ORDER BY s.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    subscriptions: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get subscription details by ID
 */
const getSubscriptionById = async (id) => {
  const result = await query(
    `SELECT s.*, u.email as user_email, u.name as user_name,
            p.name as plan_name, p.display_name as plan_display_name,
            bc.stripe_customer_id
     FROM subscriptions s
     JOIN users u ON s.user_id = u.id
     LEFT JOIN plans p ON s.plan_id = p.id
     LEFT JOIN billing_customers bc ON s.billing_customer_id = bc.id
     WHERE s.id = $1`,
    [id],
  );

  if (!result.rows[0]) {
    throw new AppError('Subscription not found.', 404, 'SUBSCRIPTION_NOT_FOUND');
  }

  return result.rows[0];
};

/**
 * List all invoices with pagination and filters
 */
const listInvoices = async ({ limit = 50, offset = 0, userId, status, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (userId) {
    conditions.push(`i.user_id = $${paramIndex}`);
    values.push(userId);
    paramIndex++;
  }

  if (status) {
    conditions.push(`i.status = $${paramIndex}`);
    values.push(status);
    paramIndex++;
  }

  if (search) {
    conditions.push(`(u.email ILIKE $${paramIndex} OR i.stripe_invoice_id ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM invoices i JOIN users u ON i.user_id = u.id ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT i.id, i.user_id, i.stripe_invoice_id, i.subscription_id,
            i.amount_due, i.amount_paid, i.currency, i.status,
            i.hosted_invoice_url, i.pdf_url,
            i.period_start, i.period_end, i.created_at,
            u.email as user_email, u.name as user_name
     FROM invoices i
     JOIN users u ON i.user_id = u.id
     ${whereClause}
     ORDER BY i.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    invoices: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get usage records for a user
 */
const getUserUsage = async (userId, { limit = 30, offset = 0 } = {}) => {
  const userCheck = await query('SELECT id FROM users WHERE id = $1', [userId]);
  if (!userCheck.rows[0]) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const result = await query(
    `SELECT id, date, emails_sent, emails_delivered, emails_bounced,
            emails_opened, emails_clicked, api_calls, created_at
     FROM usage_records
     WHERE user_id = $1
     ORDER BY date DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );

  const totals = await query(
    `SELECT
       SUM(emails_sent)::int as total_sent,
       SUM(emails_delivered)::int as total_delivered,
       SUM(emails_bounced)::int as total_bounced,
       SUM(emails_opened)::int as total_opened,
       SUM(emails_clicked)::int as total_clicked,
       SUM(api_calls)::int as total_api_calls
     FROM usage_records
     WHERE user_id = $1`,
    [userId],
  );

  return {
    usage: result.rows,
    totals: totals.rows[0],
  };
};

/**
 * Get billing overview stats
 */
const getBillingStats = async () => {
  const subscriptionStats = await query(
    `SELECT
       COUNT(*)::int as total_subscriptions,
       COUNT(*) FILTER (WHERE status = 'active')::int as active,
       COUNT(*) FILTER (WHERE status = 'past_due')::int as past_due,
       COUNT(*) FILTER (WHERE status = 'canceled')::int as canceled,
       COUNT(*) FILTER (WHERE status = 'trialing')::int as trialing
     FROM subscriptions`,
  );

  const revenueStats = await query(
    `SELECT
       COALESCE(SUM(amount_paid), 0)::int as total_revenue,
       COUNT(*)::int as total_invoices,
       COUNT(*) FILTER (WHERE status = 'paid')::int as paid_invoices,
       COUNT(*) FILTER (WHERE status = 'open')::int as open_invoices
     FROM invoices`,
  );

  const customerCount = await query(
    'SELECT COUNT(*)::int as total FROM billing_customers',
  );

  return {
    subscriptions: subscriptionStats.rows[0],
    revenue: revenueStats.rows[0],
    total_customers: customerCount.rows[0].total,
  };
};

module.exports = {
  listSubscriptions, getSubscriptionById,
  listInvoices, getUserUsage, getBillingStats,
};
