/**
 * Admin API Key Service
 * API key management for admin control plane.
 */

const crypto = require('crypto');
const { query } = require('../../config/database');
const cache = require('../../services/cache.service');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

const listApiKeys = async ({ limit = 50, offset = 0, userId, status } = {}) => {
  const conditions = [];
  const values = [];
  let pi = 1;

  if (userId) { conditions.push(`ak.user_id = $${pi}`); values.push(userId); pi++; }
  if (status) { conditions.push(`ak.status = $${pi}`); values.push(status); pi++; }

  const wc = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(`SELECT COUNT(*) as total FROM api_keys ak ${wc}`, values);
  const result = await query(
    `SELECT ak.id, ak.user_id, ak.domain_id, ak.key_name, ak.key_prefix,
            ak.status, ak.last_used_at, ak.expires_at, ak.created_at,
            d.domain_name, u.email as user_email
     FROM api_keys ak
     JOIN domains d ON ak.domain_id = d.id
     JOIN users u ON ak.user_id = u.id
     ${wc} ORDER BY ak.created_at DESC LIMIT $${pi} OFFSET $${pi + 1}`,
    [...values, limit, offset],
  );

  return { apiKeys: result.rows, total: parseInt(countResult.rows[0].total, 10), limit, offset };
};

const revokeApiKey = async (keyId, adminIp) => {
  const existing = await query(
    `SELECT ak.id, ak.key_hash, ak.key_name, ak.key_prefix, ak.user_id, d.domain_name
     FROM api_keys ak JOIN domains d ON ak.domain_id = d.id WHERE ak.id = $1`, [keyId],
  );
  if (!existing.rows[0]) {throw new AppError('API key not found.', 404, 'API_KEY_NOT_FOUND');}

  const result = await query(
    `UPDATE api_keys SET status = 'revoked', updated_at = NOW() WHERE id = $1
     RETURNING id, key_name, key_prefix, status`, [keyId],
  );

  if (existing.rows[0].key_hash) {await cache.invalidateApiKeyCache(existing.rows[0].key_hash);}
  await auditService.logAction('api_key.revoke', 'api_key', keyId, {
    keyName: existing.rows[0].key_name, userId: existing.rows[0].user_id,
  }, adminIp);

  return result.rows[0];
};

const regenerateApiKey = async (keyId, adminIp) => {
  const existing = await query(
    `SELECT ak.*, d.domain_name FROM api_keys ak
     JOIN domains d ON ak.domain_id = d.id WHERE ak.id = $1`, [keyId],
  );
  if (!existing.rows[0]) {throw new AppError('API key not found.', 404, 'API_KEY_NOT_FOUND');}
  const oldKey = existing.rows[0];

  await query('UPDATE api_keys SET status = \'revoked\', updated_at = NOW() WHERE id = $1', [keyId]);
  if (oldKey.key_hash) {await cache.invalidateApiKeyCache(oldKey.key_hash);}

  const rawKey = `eak_${crypto.randomBytes(32).toString('hex')}`;
  const keyPrefix = rawKey.substring(0, 8);
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  const newKey = await query(
    `INSERT INTO api_keys (user_id, domain_id, key_name, key_prefix, key_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, key_name, key_prefix, status, expires_at, created_at`,
    [oldKey.user_id, oldKey.domain_id, oldKey.key_name, keyPrefix, keyHash, oldKey.expires_at],
  );

  await auditService.logAction('api_key.regenerate', 'api_key', keyId, {
    oldKeyPrefix: oldKey.key_prefix, newKeyId: newKey.rows[0].id, userId: oldKey.user_id,
  }, adminIp);

  return {
    oldKey: { id: oldKey.id, key_prefix: oldKey.key_prefix, status: 'revoked' },
    newKey: { ...newKey.rows[0], raw_key: rawKey },
  };
};

module.exports = { listApiKeys, revokeApiKey, regenerateApiKey };
