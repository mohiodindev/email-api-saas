/**
 * API Key Service
 * Business logic for API key management (create, list, revoke, validate)
 */

const crypto = require('crypto');
const apiKeyRepository = require('../repositories/apiKeyRepository');
const domainRepository = require('../repositories/domainRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const cache = require('./cache.service');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const API_KEY_PREFIX = 'ea_';
const API_KEY_BYTES = 32;

/**
 * Generate a cryptographically secure API key
 * Format: ea_<64-char-hex>
 * Returns { rawKey, keyPrefix, keyHash }
 */
const generateApiKey = () => {
  const randomPart = crypto.randomBytes(API_KEY_BYTES).toString('hex');
  const rawKey = `${API_KEY_PREFIX}${randomPart}`;
  const keyPrefix = rawKey.substring(0, 10);
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  return { rawKey, keyPrefix, keyHash };
};

/**
 * Create a new API key for a domain
 */
const createApiKey = async (userId, { domainId, keyName, expiresAt }) => {
  // Check API key limit from user's plan
  const userPlan = await userPlanRepository.getUserPlan(userId);
  if (!userPlan) {
    throw new AppError('No active plan found. Please contact support.', 403, 'NO_ACTIVE_PLAN');
  }

  const activeKeyCount = await apiKeyRepository.countActiveByUserId(userId);
  if (activeKeyCount >= userPlan.api_key_limit) {
    throw new AppError(
      `API key limit reached. Your ${userPlan.plan_name} plan allows ${userPlan.api_key_limit} API key(s).`,
      403,
      'API_KEY_LIMIT_REACHED',
    );
  }

  // Verify domain exists and belongs to user
  const domain = await domainRepository.findByIdAndUserId(domainId, userId);
  if (!domain) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }

  if (!domain.is_active) {
    throw new AppError('Cannot create API key for a deactivated domain.', 400, 'DOMAIN_DEACTIVATED');
  }

  if (!domain.is_verified) {
    throw new AppError(
      'Domain must be verified before creating an API key. Please verify your domain first.',
      400,
      'DOMAIN_NOT_VERIFIED',
    );
  }

  // Validate expiration date if provided
  if (expiresAt) {
    const expirationDate = new Date(expiresAt);
    if (isNaN(expirationDate.getTime())) {
      throw new AppError('Invalid expiration date format.', 400, 'VALIDATION_ERROR');
    }
    if (expirationDate <= new Date()) {
      throw new AppError('Expiration date must be in the future.', 400, 'VALIDATION_ERROR');
    }
  }

  // Generate API key
  const { rawKey, keyPrefix, keyHash } = generateApiKey();

  // Store in database (only the hash)
  const apiKey = await apiKeyRepository.create({
    userId,
    domainId,
    keyName,
    keyPrefix,
    keyHash,
    expiresAt: expiresAt || null,
  });

  logger.info('API key created', { userId, domainId, keyId: apiKey.id, keyPrefix });

  return {
    apiKey,
    rawKey, // Only returned once on creation — never stored or retrievable again
  };
};

/**
 * List all API keys for a user (excludes revoked)
 */
const listApiKeys = async (userId) => {
  const apiKeys = await apiKeyRepository.findAllByUserId(userId);
  return apiKeys;
};

/**
 * Get a single API key with details
 */
const getApiKey = async (userId, keyId) => {
  const apiKey = await apiKeyRepository.findByIdAndUserId(keyId, userId);
  if (!apiKey) {
    throw new AppError('API key not found.', 404, 'API_KEY_NOT_FOUND');
  }
  return apiKey;
};

/**
 * Revoke an API key
 */
const revokeApiKey = async (userId, keyId) => {
  const apiKey = await apiKeyRepository.findByIdAndUserId(keyId, userId);
  if (!apiKey) {
    throw new AppError('API key not found.', 404, 'API_KEY_NOT_FOUND');
  }

  if (apiKey.status === 'revoked') {
    throw new AppError('API key is already revoked.', 400, 'API_KEY_ALREADY_REVOKED');
  }

  const revoked = await apiKeyRepository.revoke(keyId, userId);

  // Invalidate cache for this key
  if (apiKey.key_hash) {
    await cache.invalidateApiKeyCache(apiKey.key_hash);
  }

  logger.info('API key revoked', { userId, keyId, keyPrefix: apiKey.key_prefix });

  return revoked;
};

/**
 * Validate an API key from a request
 * Returns the full key record with domain and user info
 * Used by the API key auth middleware (Phase 6)
 */
const validateApiKey = async (rawKey) => {
  if (!rawKey || typeof rawKey !== 'string') {
    throw new AppError('API key is required.', 401, 'API_KEY_REQUIRED');
  }

  if (!rawKey.startsWith(API_KEY_PREFIX)) {
    throw new AppError('Invalid API key format.', 401, 'INVALID_API_KEY');
  }

  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  // Check cache first
  let apiKeyRecord = await cache.getApiKeyCache(keyHash);
  if (!apiKeyRecord) {
    apiKeyRecord = await apiKeyRepository.findByKeyHash(keyHash);
    if (apiKeyRecord) {
      await cache.setApiKeyCache(keyHash, apiKeyRecord);
    }
  }

  if (!apiKeyRecord) {
    throw new AppError('Invalid API key.', 401, 'INVALID_API_KEY');
  }

  if (apiKeyRecord.status === 'revoked') {
    throw new AppError('This API key has been revoked.', 401, 'API_KEY_REVOKED');
  }

  if (apiKeyRecord.status === 'expired' || (apiKeyRecord.expires_at && new Date(apiKeyRecord.expires_at) < new Date())) {
    throw new AppError('This API key has expired.', 401, 'API_KEY_EXPIRED');
  }

  if (!apiKeyRecord.user_active) {
    throw new AppError('Account is deactivated.', 401, 'ACCOUNT_DEACTIVATED');
  }

  if (!apiKeyRecord.domain_active) {
    throw new AppError('The domain associated with this API key has been deactivated.', 401, 'DOMAIN_DEACTIVATED');
  }

  if (!apiKeyRecord.is_verified) {
    throw new AppError('The domain associated with this API key is not verified.', 401, 'DOMAIN_NOT_VERIFIED');
  }

  // Update last used timestamp (fire and forget)
  apiKeyRepository.updateLastUsed(apiKeyRecord.id).catch((err) => {
    logger.error('Failed to update API key last_used_at', { keyId: apiKeyRecord.id, error: err.message });
  });

  return apiKeyRecord;
};

module.exports = {
  createApiKey,
  listApiKeys,
  getApiKey,
  revokeApiKey,
  validateApiKey,
};
