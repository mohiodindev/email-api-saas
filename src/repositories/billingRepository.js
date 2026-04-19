/**
 * Billing Repository
 *
 * Data access for billing_customers, subscriptions, invoices, usage_records.
 */

const { query, getClient } = require('../config/database');

// ── Billing Customers ────────────────────────────────────────

const createCustomer = async ({ userId, stripeCustomerId, metadata = {} }) => {
  const result = await query(
    `INSERT INTO billing_customers (user_id, stripe_customer_id, metadata)
     VALUES ($1, $2, $3::jsonb)
     RETURNING *`,
    [userId, stripeCustomerId, JSON.stringify(metadata)],
  );
  return result.rows[0];
};

const findCustomerByUserId = async (userId) => {
  const result = await query(
    'SELECT * FROM billing_customers WHERE user_id = $1',
    [userId],
  );
  return result.rows[0] || null;
};

const findCustomerByStripeId = async (stripeCustomerId) => {
  const result = await query(
    'SELECT * FROM billing_customers WHERE stripe_customer_id = $1',
    [stripeCustomerId],
  );
  return result.rows[0] || null;
};

// ── Subscriptions ────────────────────────────────────────────

const createSubscription = async ({
  userId, billingCustomerId, stripeSubscriptionId, stripePriceId,
  planId, status, currentPeriodStart, currentPeriodEnd, metadata = {},
}) => {
  const result = await query(
    `INSERT INTO subscriptions
       (user_id, billing_customer_id, stripe_subscription_id, stripe_price_id,
        plan_id, status, current_period_start, current_period_end, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
     RETURNING *`,
    [
      userId, billingCustomerId, stripeSubscriptionId, stripePriceId,
      planId, status, currentPeriodStart, currentPeriodEnd, JSON.stringify(metadata),
    ],
  );
  return result.rows[0];
};

const findSubscriptionByStripeId = async (stripeSubscriptionId) => {
  const result = await query(
    'SELECT * FROM subscriptions WHERE stripe_subscription_id = $1',
    [stripeSubscriptionId],
  );
  return result.rows[0] || null;
};

const findActiveSubscription = async (userId) => {
  const result = await query(
    `SELECT s.*, p.name AS plan_name, p.emails_per_month, p.rate_limit_per_second
     FROM subscriptions s
     LEFT JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1 AND s.status IN ('active', 'trialing')
     ORDER BY s.created_at DESC
     LIMIT 1`,
    [userId],
  );
  return result.rows[0] || null;
};

const listSubscriptions = async (userId) => {
  const result = await query(
    `SELECT s.*, p.name AS plan_name
     FROM subscriptions s
     LEFT JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1
     ORDER BY s.created_at DESC`,
    [userId],
  );
  return result.rows;
};

const updateSubscription = async (stripeSubscriptionId, fields) => {
  const sets = [];
  const values = [];
  let idx = 1;

  if (fields.status !== undefined) { sets.push(`status = $${idx++}`); values.push(fields.status); }
  if (fields.stripePriceId !== undefined) { sets.push(`stripe_price_id = $${idx++}`); values.push(fields.stripePriceId); }
  if (fields.planId !== undefined) { sets.push(`plan_id = $${idx++}`); values.push(fields.planId); }
  if (fields.currentPeriodStart !== undefined) { sets.push(`current_period_start = $${idx++}`); values.push(fields.currentPeriodStart); }
  if (fields.currentPeriodEnd !== undefined) { sets.push(`current_period_end = $${idx++}`); values.push(fields.currentPeriodEnd); }
  if (fields.cancelAt !== undefined) { sets.push(`cancel_at = $${idx++}`); values.push(fields.cancelAt); }
  if (fields.canceledAt !== undefined) { sets.push(`canceled_at = $${idx++}`); values.push(fields.canceledAt); }
  if (fields.metadata !== undefined) { sets.push(`metadata = $${idx++}::jsonb`); values.push(JSON.stringify(fields.metadata)); }

  if (sets.length === 0) return findSubscriptionByStripeId(stripeSubscriptionId);

  sets.push('updated_at = NOW()');
  values.push(stripeSubscriptionId);

  const result = await query(
    `UPDATE subscriptions SET ${sets.join(', ')} WHERE stripe_subscription_id = $${idx} RETURNING *`,
    values,
  );
  return result.rows[0] || null;
};

// ── Invoices ─────────────────────────────────────────────────

const upsertInvoice = async ({
  userId, stripeInvoiceId, subscriptionId, amountDue, amountPaid,
  currency, status, hostedInvoiceUrl, pdfUrl, periodStart, periodEnd,
}) => {
  const result = await query(
    `INSERT INTO invoices
       (user_id, stripe_invoice_id, subscription_id, amount_due, amount_paid,
        currency, status, hosted_invoice_url, pdf_url, period_start, period_end)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (stripe_invoice_id)
     DO UPDATE SET
       amount_due = $4, amount_paid = $5, status = $7,
       hosted_invoice_url = $8, pdf_url = $9
     RETURNING *`,
    [
      userId, stripeInvoiceId, subscriptionId, amountDue, amountPaid,
      currency, status, hostedInvoiceUrl, pdfUrl, periodStart, periodEnd,
    ],
  );
  return result.rows[0];
};

const listInvoices = async (userId, { limit = 20, offset = 0 } = {}) => {
  const result = await query(
    `SELECT * FROM invoices
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );
  return result.rows;
};

// ── Usage Records ────────────────────────────────────────────

const incrementUsage = async (userId, field, amount = 1) => {
  const validFields = ['emails_sent', 'emails_delivered', 'emails_bounced', 'emails_opened', 'emails_clicked', 'api_calls'];
  if (!validFields.includes(field)) {
    throw new Error(`Invalid usage field: ${field}`);
  }

  const result = await query(
    `INSERT INTO usage_records (user_id, date, ${field})
     VALUES ($1, CURRENT_DATE, $2)
     ON CONFLICT (user_id, date)
     DO UPDATE SET ${field} = usage_records.${field} + $2, updated_at = NOW()
     RETURNING *`,
    [userId, amount],
  );
  return result.rows[0];
};

const getUsage = async (userId, { startDate, endDate } = {}) => {
  const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const end = endDate || new Date().toISOString().split('T')[0];

  const result = await query(
    `SELECT * FROM usage_records
     WHERE user_id = $1 AND date >= $2 AND date <= $3
     ORDER BY date ASC`,
    [userId, start, end],
  );
  return result.rows;
};

const getUsageSummary = async (userId, { startDate, endDate } = {}) => {
  const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const end = endDate || new Date().toISOString().split('T')[0];

  const result = await query(
    `SELECT
       COALESCE(SUM(emails_sent), 0) AS total_emails_sent,
       COALESCE(SUM(emails_delivered), 0) AS total_emails_delivered,
       COALESCE(SUM(emails_bounced), 0) AS total_emails_bounced,
       COALESCE(SUM(emails_opened), 0) AS total_emails_opened,
       COALESCE(SUM(emails_clicked), 0) AS total_emails_clicked,
       COALESCE(SUM(api_calls), 0) AS total_api_calls
     FROM usage_records
     WHERE user_id = $1 AND date >= $2 AND date <= $3`,
    [userId, start, end],
  );
  return result.rows[0];
};

const getCurrentMonthUsage = async (userId) => {
  const result = await query(
    `SELECT
       COALESCE(SUM(emails_sent), 0) AS emails_sent,
       COALESCE(SUM(emails_delivered), 0) AS emails_delivered,
       COALESCE(SUM(emails_bounced), 0) AS emails_bounced,
       COALESCE(SUM(api_calls), 0) AS api_calls
     FROM usage_records
     WHERE user_id = $1
       AND date >= date_trunc('month', CURRENT_DATE)
       AND date <= CURRENT_DATE`,
    [userId],
  );
  return result.rows[0];
};

module.exports = {
  createCustomer,
  findCustomerByUserId,
  findCustomerByStripeId,
  createSubscription,
  findSubscriptionByStripeId,
  findActiveSubscription,
  listSubscriptions,
  updateSubscription,
  upsertInvoice,
  listInvoices,
  incrementUsage,
  getUsage,
  getUsageSummary,
  getCurrentMonthUsage,
};
