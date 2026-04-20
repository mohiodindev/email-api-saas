/**
 * Admin Bounce Events Service
 * View/search bounce events across all users for deliverability monitoring.
 */

const { query } = require('../../config/database');

/**
 * List bounce events with pagination and filters
 */
const listBounceEvents = async ({ limit = 50, offset = 0, userId, bounceType, provider, email, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (userId) {
    conditions.push(`be.user_id = $${paramIndex}`);
    values.push(userId);
    paramIndex++;
  }

  if (bounceType) {
    conditions.push(`be.bounce_type = $${paramIndex}`);
    values.push(bounceType);
    paramIndex++;
  }

  if (provider) {
    conditions.push(`be.provider = $${paramIndex}`);
    values.push(provider);
    paramIndex++;
  }

  if (email) {
    conditions.push(`be.email = $${paramIndex}`);
    values.push(email);
    paramIndex++;
  }

  if (search) {
    conditions.push(`(be.email ILIKE $${paramIndex} OR be.diagnostic_code ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM bounce_events be ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT be.id, be.user_id, be.email, be.bounce_type, be.provider,
            be.provider_event_id, be.email_log_id, be.diagnostic_code,
            be.suppressed, be.created_at,
            u.email as user_email, u.name as user_name
     FROM bounce_events be
     JOIN users u ON be.user_id = u.id
     ${whereClause}
     ORDER BY be.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    bounce_events: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get a single bounce event by ID (includes raw payload)
 */
const getBounceEventById = async (id) => {
  const result = await query(
    `SELECT be.*, u.email as user_email, u.name as user_name
     FROM bounce_events be
     JOIN users u ON be.user_id = u.id
     WHERE be.id = $1`,
    [id],
  );

  if (!result.rows[0]) {
    const { AppError } = require('../../middleware/errorHandler');
    throw new AppError('Bounce event not found.', 404, 'BOUNCE_EVENT_NOT_FOUND');
  }

  return result.rows[0];
};

/**
 * Get aggregate bounce statistics
 */
const getBounceStats = async ({ days = 30 } = {}) => {
  const result = await query(
    `SELECT
       COUNT(*)::int as total_events,
       COUNT(*) FILTER (WHERE bounce_type = 'hard')::int as hard_bounces,
       COUNT(*) FILTER (WHERE bounce_type = 'soft')::int as soft_bounces,
       COUNT(*) FILTER (WHERE bounce_type = 'complaint')::int as complaints,
       COUNT(*) FILTER (WHERE bounce_type = 'unsubscribe')::int as unsubscribes,
       COUNT(*) FILTER (WHERE suppressed = true)::int as auto_suppressed,
       COUNT(DISTINCT email)::int as unique_emails,
       COUNT(DISTINCT user_id)::int as affected_users
     FROM bounce_events
     WHERE created_at >= NOW() - ($1 || ' days')::interval`,
    [days],
  );

  const byProvider = await query(
    `SELECT provider, COUNT(*)::int as count
     FROM bounce_events
     WHERE created_at >= NOW() - ($1 || ' days')::interval
     GROUP BY provider
     ORDER BY count DESC`,
    [days],
  );

  const daily = await query(
    `SELECT DATE(created_at) as date, COUNT(*)::int as count,
            COUNT(*) FILTER (WHERE bounce_type = 'hard')::int as hard,
            COUNT(*) FILTER (WHERE bounce_type = 'soft')::int as soft,
            COUNT(*) FILTER (WHERE bounce_type = 'complaint')::int as complaints
     FROM bounce_events
     WHERE created_at >= NOW() - ($1 || ' days')::interval
     GROUP BY DATE(created_at)
     ORDER BY date DESC`,
    [days],
  );

  return {
    summary: result.rows[0],
    by_provider: byProvider.rows,
    daily: daily.rows,
  };
};

module.exports = { listBounceEvents, getBounceEventById, getBounceStats };
