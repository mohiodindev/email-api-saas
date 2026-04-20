/**
 * Admin Stats Dashboard Service
 * Aggregate system stats: total users, emails sent, bounce rate, etc.
 */

const { query } = require('../../config/database');

/**
 * Get aggregate system-wide statistics
 */
const getSystemStats = async () => {
  const userStats = await query(
    `SELECT
       COUNT(*)::int as total_users,
       COUNT(*) FILTER (WHERE is_active = true)::int as active_users,
       COUNT(*) FILTER (WHERE is_active = false)::int as suspended_users,
       COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int as new_users_30d,
       COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int as new_users_7d
     FROM users`,
  );

  const emailStats = await query(
    `SELECT
       COUNT(*)::int as total_emails,
       COUNT(*) FILTER (WHERE status = 'sent')::int as sent,
       COUNT(*) FILTER (WHERE status = 'delivered')::int as delivered,
       COUNT(*) FILTER (WHERE status = 'bounced')::int as bounced,
       COUNT(*) FILTER (WHERE status = 'failed')::int as failed,
       COUNT(*) FILTER (WHERE status = 'queued')::int as queued,
       COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int as last_24h,
       COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int as last_7d
     FROM email_logs`,
  );

  const domainStats = await query(
    `SELECT
       COUNT(*)::int as total_domains,
       COUNT(*) FILTER (WHERE is_verified = true)::int as verified,
       COUNT(*) FILTER (WHERE is_active = true)::int as active
     FROM domains`,
  );

  const apiKeyStats = await query(
    `SELECT
       COUNT(*)::int as total_keys,
       COUNT(*) FILTER (WHERE status = 'active')::int as active_keys,
       COUNT(*) FILTER (WHERE status = 'revoked')::int as revoked_keys
     FROM api_keys`,
  );

  const suppressionStats = await query(
    `SELECT
       COUNT(*)::int as total_suppressed,
       COUNT(*) FILTER (WHERE reason = 'bounce')::int as bounces,
       COUNT(*) FILTER (WHERE reason = 'complaint')::int as complaints,
       COUNT(*) FILTER (WHERE reason = 'manual')::int as manual,
       COUNT(*) FILTER (WHERE reason = 'unsubscribe')::int as unsubscribes
     FROM suppression_list`,
  );

  const mailboxStats = await query(
    `SELECT
       COUNT(*)::int as total_mailboxes,
       COUNT(*) FILTER (WHERE is_active = true)::int as active_mailboxes
     FROM mailboxes`,
  );

  const orgStats = await query(
    `SELECT
       COUNT(*)::int as total_organizations,
       COUNT(*) FILTER (WHERE is_active = true)::int as active_organizations
     FROM organizations`,
  );

  const bounceRate = emailStats.rows[0].delivered > 0
    ? ((emailStats.rows[0].bounced / (emailStats.rows[0].delivered + emailStats.rows[0].bounced)) * 100).toFixed(2)
    : '0.00';

  return {
    users: userStats.rows[0],
    emails: { ...emailStats.rows[0], bounce_rate_pct: parseFloat(bounceRate) },
    domains: domainStats.rows[0],
    api_keys: apiKeyStats.rows[0],
    suppressions: suppressionStats.rows[0],
    mailboxes: mailboxStats.rows[0],
    organizations: orgStats.rows[0],
  };
};

/**
 * Get daily email volume for the last N days
 */
const getDailyVolume = async ({ days = 30 } = {}) => {
  const result = await query(
    `SELECT
       DATE(created_at) as date,
       COUNT(*)::int as total,
       COUNT(*) FILTER (WHERE status = 'delivered')::int as delivered,
       COUNT(*) FILTER (WHERE status = 'bounced')::int as bounced,
       COUNT(*) FILTER (WHERE status = 'failed')::int as failed
     FROM email_logs
     WHERE created_at >= NOW() - ($1 || ' days')::interval
     GROUP BY DATE(created_at)
     ORDER BY date DESC`,
    [days],
  );

  return { daily_volume: result.rows };
};

/**
 * Get top senders by email volume
 */
const getTopSenders = async ({ limit = 10, days = 30 } = {}) => {
  const result = await query(
    `SELECT u.id, u.email, u.name,
            COUNT(*)::int as total_sent,
            COUNT(*) FILTER (WHERE el.status = 'delivered')::int as delivered,
            COUNT(*) FILTER (WHERE el.status = 'bounced')::int as bounced
     FROM email_logs el
     JOIN users u ON el.user_id = u.id
     WHERE el.created_at >= NOW() - ($1 || ' days')::interval
     GROUP BY u.id, u.email, u.name
     ORDER BY total_sent DESC
     LIMIT $2`,
    [days, limit],
  );

  return { top_senders: result.rows };
};

module.exports = { getSystemStats, getDailyVolume, getTopSenders };
