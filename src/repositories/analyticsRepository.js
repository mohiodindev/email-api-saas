/**
 * Analytics Repository
 * Aggregate SQL queries for email analytics and reporting
 */

const { query } = require('../config/database');

/**
 * Get total email counts by status for a user
 * Optionally filtered by date range and domain
 */
const getStatusCounts = async (userId, { startDate, endDate, domainId } = {}) => {
  const conditions = ['el.user_id = $1'];
  const values = [userId];
  let paramIndex = 2;

  if (startDate) {
    conditions.push(`el.created_at >= $${paramIndex}`);
    values.push(startDate);
    paramIndex++;
  }

  if (endDate) {
    conditions.push(`el.created_at <= $${paramIndex}`);
    values.push(endDate);
    paramIndex++;
  }

  if (domainId) {
    conditions.push(`el.domain_id = $${paramIndex}`);
    values.push(domainId);
    paramIndex++;
  }

  const whereClause = conditions.join(' AND ');

  const result = await query(
    `SELECT
       status,
       COUNT(*)::int AS count
     FROM email_logs el
     WHERE ${whereClause}
     GROUP BY status
     ORDER BY status`,
    values,
  );

  return result.rows;
};

/**
 * Get daily email counts for a user over a date range
 * Returns one row per day with status breakdown
 */
const getDailyCounts = async (userId, { startDate, endDate, domainId } = {}) => {
  const conditions = ['el.user_id = $1'];
  const values = [userId];
  let paramIndex = 2;

  if (startDate) {
    conditions.push(`el.created_at >= $${paramIndex}`);
    values.push(startDate);
    paramIndex++;
  }

  if (endDate) {
    conditions.push(`el.created_at <= $${paramIndex}`);
    values.push(endDate);
    paramIndex++;
  }

  if (domainId) {
    conditions.push(`el.domain_id = $${paramIndex}`);
    values.push(domainId);
    paramIndex++;
  }

  const whereClause = conditions.join(' AND ');

  const result = await query(
    `SELECT
       DATE(el.created_at) AS date,
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE el.status = 'sent')::int AS sent,
       COUNT(*) FILTER (WHERE el.status = 'delivered')::int AS delivered,
       COUNT(*) FILTER (WHERE el.status = 'bounced')::int AS bounced,
       COUNT(*) FILTER (WHERE el.status = 'failed')::int AS failed,
       COUNT(*) FILTER (WHERE el.status = 'queued')::int AS queued
     FROM email_logs el
     WHERE ${whereClause}
     GROUP BY DATE(el.created_at)
     ORDER BY DATE(el.created_at) ASC`,
    values,
  );

  return result.rows;
};

/**
 * Get per-domain email stats for a user
 */
const getDomainStats = async (userId, { startDate, endDate } = {}) => {
  const conditions = ['el.user_id = $1', 'd.is_active = true'];
  const values = [userId];
  let paramIndex = 2;

  if (startDate) {
    conditions.push(`el.created_at >= $${paramIndex}`);
    values.push(startDate);
    paramIndex++;
  }

  if (endDate) {
    conditions.push(`el.created_at <= $${paramIndex}`);
    values.push(endDate);
    paramIndex++;
  }

  const whereClause = conditions.join(' AND ');

  const result = await query(
    `SELECT
       d.id AS domain_id,
       d.domain_name,
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE el.status = 'sent')::int AS sent,
       COUNT(*) FILTER (WHERE el.status = 'delivered')::int AS delivered,
       COUNT(*) FILTER (WHERE el.status = 'bounced')::int AS bounced,
       COUNT(*) FILTER (WHERE el.status = 'failed')::int AS failed
     FROM email_logs el
     JOIN domains d ON el.domain_id = d.id
     WHERE ${whereClause}
     GROUP BY d.id, d.domain_name
     ORDER BY total DESC`,
    values,
  );

  return result.rows;
};

/**
 * Get recent email activity (last N emails)
 */
const getRecentActivity = async (userId, limit = 10) => {
  const result = await query(
    `SELECT
       el.id,
       el.from_email,
       el.to_email,
       el.subject,
       el.status,
       el.created_at,
       el.sent_at,
       el.delivered_at,
       el.bounced_at,
       d.domain_name
     FROM email_logs el
     JOIN domains d ON el.domain_id = d.id
     WHERE el.user_id = $1
     ORDER BY el.created_at DESC
     LIMIT $2`,
    [userId, limit],
  );

  return result.rows;
};

/**
 * Get hourly distribution of emails for a specific day
 */
const getHourlyDistribution = async (userId, date) => {
  const result = await query(
    `SELECT
       EXTRACT(HOUR FROM el.created_at) AS hour,
       COUNT(*)::int AS count
     FROM email_logs el
     WHERE el.user_id = $1
       AND DATE(el.created_at) = $2
     GROUP BY EXTRACT(HOUR FROM el.created_at)
     ORDER BY hour ASC`,
    [userId, date],
  );

  // Fill in missing hours with 0
  const hourMap = {};
  result.rows.forEach((row) => {
    hourMap[row.hour] = row.count;
  });

  const hours = [];
  for (let h = 0; h < 24; h++) {
    hours.push({ hour: h, count: hourMap[h] || 0 });
  }

  return hours;
};

/**
 * Update email log status (for webhook delivery/bounce updates)
 */
const updateEmailStatus = async (messageId, { status, smtpResponse, errorMessage }) => {
  const timestampField = {
    delivered: 'delivered_at',
    bounced: 'bounced_at',
  }[status];

  const setClauses = ['status = $1'];
  const values = [status];
  let paramIndex = 2;

  if (smtpResponse) {
    setClauses.push(`smtp_response = $${paramIndex}`);
    values.push(smtpResponse);
    paramIndex++;
  }

  if (errorMessage) {
    setClauses.push(`error_message = $${paramIndex}`);
    values.push(errorMessage);
    paramIndex++;
  }

  if (timestampField) {
    setClauses.push(`${timestampField} = NOW()`);
  }

  const result = await query(
    `UPDATE email_logs SET ${setClauses.join(', ')}
     WHERE message_id = $${paramIndex}
     RETURNING id, user_id, status, message_id, from_email, to_email`,
    [...values, messageId],
  );

  return result.rows[0] || null;
};

module.exports = {
  getStatusCounts,
  getDailyCounts,
  getDomainStats,
  getRecentActivity,
  getHourlyDistribution,
  updateEmailStatus,
};
