/**
 * Token Blacklist Service
 * Redis-backed blacklist for revoked refresh tokens.
 * Enables secure refresh token rotation — old tokens are blacklisted on use.
 */

const { getSharedRedis } = require('../config/redisClient');
const logger = require('../utils/logger');

/**
 * Add a token's JTI (JWT ID) to the blacklist.
 * TTL matches the token's remaining lifetime so entries auto-expire.
 *
 * @param {string} jti - Unique token identifier
 * @param {number} expiresAt - Token expiry as Unix timestamp (seconds)
 */
const blacklist = async (jti, expiresAt) => {
  const client = getSharedRedis();
  const ttl = Math.max(expiresAt - Math.floor(Date.now() / 1000), 60);

  try {
    await client.set(`bl:${jti}`, '1', 'EX', ttl);
  } catch (err) {
    logger.error('Failed to blacklist token', { jti, error: err.message });
  }
};

/**
 * Check whether a token's JTI has been blacklisted.
 *
 * @param {string} jti - Unique token identifier
 * @returns {Promise<boolean>} true if blacklisted
 */
const isBlacklisted = async (jti) => {
  if (!jti) {
    return false;
  }

  const client = getSharedRedis();

  try {
    const result = await client.get(`bl:${jti}`);
    return result !== null;
  } catch (err) {
    // Fail closed — if we can't check, reject the token for safety
    logger.error('Blacklist check failed — rejecting token for safety', { jti, error: err.message });
    return true;
  }
};

/**
 * Close is now a no-op — Redis lifecycle managed by shared client.
 */
const close = async () => {};

module.exports = { blacklist, isBlacklisted, close };
