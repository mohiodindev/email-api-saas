/**
 * Suppression List Repository
 * Database queries for the suppression_list table
 */

const { query } = require('../config/database');

/**
 * Check if an email address is suppressed
 */
const isSuppressed = async (email) => {
  const result = await query(
    'SELECT id, reason FROM suppression_list WHERE email = $1',
    [email.toLowerCase()],
  );
  return result.rows[0] || null;
};

/**
 * Check if any of the given email addresses are suppressed
 * Returns array of suppressed entries
 */
const findSuppressed = async (emails) => {
  if (!emails || emails.length === 0) {
    return [];
  }

  const lowerEmails = emails.map((e) => e.toLowerCase());
  const placeholders = lowerEmails.map((_, i) => `$${i + 1}`).join(', ');

  const result = await query(
    `SELECT email, reason FROM suppression_list WHERE email IN (${placeholders})`,
    lowerEmails,
  );
  return result.rows;
};

/**
 * Add an email to the suppression list
 */
const add = async ({ email, reason = 'manual', source = null }) => {
  const result = await query(
    `INSERT INTO suppression_list (email, reason, source)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET reason = $2, source = $3
     RETURNING *`,
    [email.toLowerCase(), reason, source],
  );
  return result.rows[0];
};

/**
 * Remove an email from the suppression list
 */
const remove = async (email) => {
  const result = await query(
    'DELETE FROM suppression_list WHERE email = $1 RETURNING *',
    [email.toLowerCase()],
  );
  return result.rows[0] || null;
};

/**
 * List all suppressed emails with pagination
 */
const findAll = async ({ limit = 50, offset = 0 } = {}) => {
  const countResult = await query('SELECT COUNT(*) as total FROM suppression_list');

  const result = await query(
    `SELECT * FROM suppression_list
     ORDER BY created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset],
  );

  return {
    entries: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

module.exports = {
  isSuppressed,
  findSuppressed,
  add,
  remove,
  findAll,
};
