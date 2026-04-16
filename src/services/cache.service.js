/**
 * Cache Service
 * Redis-based caching layer for frequently accessed data.
 * Provides cache-aside pattern for API key validation and user plan lookups.
 */

const { getSharedRedis } = require('../config/redisClient');
const logger = require('../utils/logger');

const TTL = {
  API_KEY: 300,      // 5 minutes
  USER_PLAN: 300,    // 5 minutes
};

const PREFIXES = {
  API_KEY: 'cache:apikey:',
  USER_PLAN: 'cache:plan:',
};

/**
 * Get a cached value by key.
 * @returns {Promise<object|null>} Parsed JSON or null if miss
 */
const get = async (key) => {
  try {
    const client = getSharedRedis();
    const raw = await client.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.debug('Cache get error (non-fatal)', { key, error: err.message });
    return null;
  }
};

/**
 * Set a cached value with TTL.
 */
const set = async (key, value, ttl) => {
  try {
    const client = getSharedRedis();
    await client.set(key, JSON.stringify(value), 'EX', ttl);
  } catch (err) {
    logger.debug('Cache set error (non-fatal)', { key, error: err.message });
  }
};

/**
 * Delete a cached value.
 */
const del = async (key) => {
  try {
    const client = getSharedRedis();
    await client.del(key);
  } catch (err) {
    logger.debug('Cache del error (non-fatal)', { key, error: err.message });
  }
};

// --- API Key cache helpers ---

const getApiKeyCache = (keyHash) => get(`${PREFIXES.API_KEY}${keyHash}`);
const setApiKeyCache = (keyHash, record) => set(`${PREFIXES.API_KEY}${keyHash}`, record, TTL.API_KEY);
const invalidateApiKeyCache = (keyHash) => del(`${PREFIXES.API_KEY}${keyHash}`);

// --- User Plan cache helpers ---

const getUserPlanCache = (userId) => get(`${PREFIXES.USER_PLAN}${userId}`);
const setUserPlanCache = (userId, plan) => set(`${PREFIXES.USER_PLAN}${userId}`, plan, TTL.USER_PLAN);
const invalidateUserPlanCache = (userId) => del(`${PREFIXES.USER_PLAN}${userId}`);

module.exports = {
  get,
  set,
  del,
  getApiKeyCache,
  setApiKeyCache,
  invalidateApiKeyCache,
  getUserPlanCache,
  setUserPlanCache,
  invalidateUserPlanCache,
};
