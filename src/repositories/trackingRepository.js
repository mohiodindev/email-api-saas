/**
 * Tracking Repository
 * DB access for tracking_events + tracking_links.
 */

const { query } = require('../config/database');

const createLink = async ({ emailLogId, url, slug }) => {
  const result = await query(
    `INSERT INTO tracking_links (email_log_id, url, slug)
     VALUES ($1, $2, $3)
     RETURNING id, email_log_id, url, slug, click_count, created_at`,
    [emailLogId, url, slug],
  );
  return result.rows[0];
};

const findLinkBySlug = async (slug) => {
  const result = await query(
    `SELECT tl.id, tl.email_log_id, tl.url, tl.slug, tl.click_count,
            el.user_id
     FROM tracking_links tl
     JOIN email_logs el ON el.id = tl.email_log_id
     WHERE tl.slug = $1`,
    [slug],
  );
  return result.rows[0] || null;
};

const incrementLinkClick = async (id) => {
  await query(
    'UPDATE tracking_links SET click_count = click_count + 1 WHERE id = $1',
    [id],
  );
};

/**
 * Insert a tracking event and bump the denormalised counters on email_logs.
 * Also returns whether this was the *first* event of its type (useful so
 * the caller only emits one email.opened / email.clicked webhook per log).
 */
const recordEvent = async ({
  emailLogId,
  userId,
  eventType,
  linkId = null,
  ip = null,
  userAgent = null,
  referer = null,
}) => {
  const insert = await query(
    `INSERT INTO tracking_events (email_log_id, user_id, event_type, link_id, ip, user_agent, referer)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, occurred_at`,
    [emailLogId, userId, eventType, linkId, ip, userAgent, referer],
  );

  let firstOccurrence = false;

  if (eventType === 'open') {
    const updateResult = await query(
      `UPDATE email_logs
       SET open_count = open_count + 1,
           first_opened_at = COALESCE(first_opened_at, NOW())
       WHERE id = $1
       RETURNING (first_opened_at = NOW() OR open_count = 1) AS first_flag`,
      [emailLogId],
    );
    firstOccurrence = updateResult.rows[0]?.first_flag === true;
  } else if (eventType === 'click') {
    const updateResult = await query(
      `UPDATE email_logs
       SET click_count = click_count + 1,
           first_clicked_at = COALESCE(first_clicked_at, NOW())
       WHERE id = $1
       RETURNING (first_clicked_at = NOW() OR click_count = 1) AS first_flag`,
      [emailLogId],
    );
    firstOccurrence = updateResult.rows[0]?.first_flag === true;
  }

  return {
    id: insert.rows[0].id,
    occurredAt: insert.rows[0].occurred_at,
    firstOccurrence,
  };
};

const listEventsForLog = async (emailLogId, userId, { limit = 100, offset = 0 } = {}) => {
  const result = await query(
    `SELECT te.id, te.event_type, te.link_id, te.ip, te.user_agent, te.referer, te.occurred_at,
            tl.url
     FROM tracking_events te
     LEFT JOIN tracking_links tl ON tl.id = te.link_id
     WHERE te.email_log_id = $1 AND te.user_id = $2
     ORDER BY te.occurred_at DESC
     LIMIT $3 OFFSET $4`,
    [emailLogId, userId, limit, offset],
  );
  return result.rows;
};

module.exports = {
  createLink,
  findLinkBySlug,
  incrementLinkClick,
  recordEvent,
  listEventsForLog,
};
