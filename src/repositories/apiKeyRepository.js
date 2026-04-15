/**
 * API Key Repository
 * Database queries for the api_keys table
 */

const { query } = require('../config/database');

const create = async ({ userId, domainId, keyName, keyPrefix, keyHash, expiresAt }) => {
  const result = await query(
    `INSERT INTO api_keys (user_id, domain_id, key_name, key_prefix, key_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, user_id, domain_id, key_name, key_prefix, status, expires_at, created_at`,
    [userId, domainId, keyName, keyPrefix, keyHash, expiresAt || null],
  );
  return result.rows[0];
};

const findByIdAndUserId = async (id, userId) => {
  const result = await query(
    `SELECT ak.id, ak.user_id, ak.domain_id, ak.key_name, ak.key_prefix, ak.status,
            ak.last_used_at, ak.expires_at, ak.created_at, ak.updated_at,
            d.domain_name, d.is_verified, d.is_active as domain_active
     FROM api_keys ak
     JOIN domains d ON ak.domain_id = d.id
     WHERE ak.id = $1 AND ak.user_id = $2`,
    [id, userId],
  );
  return result.rows[0] || null;
};

const findAllByUserId = async (userId) => {
  const result = await query(
    `SELECT ak.id, ak.domain_id, ak.key_name, ak.key_prefix, ak.status,
            ak.last_used_at, ak.expires_at, ak.created_at, ak.updated_at,
            d.domain_name, d.is_verified
     FROM api_keys ak
     JOIN domains d ON ak.domain_id = d.id
     WHERE ak.user_id = $1 AND ak.status != 'revoked'
     ORDER BY ak.created_at DESC`,
    [userId],
  );
  return result.rows;
};

const countActiveByUserId = async (userId) => {
  const result = await query(
    "SELECT COUNT(*) as count FROM api_keys WHERE user_id = $1 AND status = 'active'",
    [userId],
  );
  return parseInt(result.rows[0].count, 10);
};

const findByKeyHash = async (keyHash) => {
  const result = await query(
    `SELECT ak.id, ak.user_id, ak.domain_id, ak.key_name, ak.key_prefix, ak.key_hash,
            ak.status, ak.last_used_at, ak.expires_at, ak.created_at,
            d.domain_name, d.is_verified, d.is_active as domain_active,
            u.email as user_email, u.is_active as user_active
     FROM api_keys ak
     JOIN domains d ON ak.domain_id = d.id
     JOIN users u ON ak.user_id = u.id
     WHERE ak.key_hash = $1`,
    [keyHash],
  );
  return result.rows[0] || null;
};

const revoke = async (id, userId) => {
  const result = await query(
    `UPDATE api_keys
     SET status = 'revoked',
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id, key_name, key_prefix, status, updated_at`,
    [id, userId],
  );
  return result.rows[0] || null;
};

const updateLastUsed = async (id) => {
  await query(
    'UPDATE api_keys SET last_used_at = NOW() WHERE id = $1',
    [id],
  );
};

module.exports = {
  create,
  findByIdAndUserId,
  findAllByUserId,
  countActiveByUserId,
  findByKeyHash,
  revoke,
  updateLastUsed,
};
