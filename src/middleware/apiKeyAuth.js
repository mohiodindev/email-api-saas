/**
 * API Key Authentication Middleware
 * Authenticates requests using API keys (X-API-Key header)
 * Used for email sending endpoints (Phase 6)
 */

const apiKeyService = require('../services/apiKeyService');
const { AppError } = require('./errorHandler');

const authenticateApiKey = async (req, res, next) => {
  const apiKey = req.headers['x-api-key'];

  if (!apiKey) {
    throw new AppError('API key is required. Provide it via the X-API-Key header.', 401, 'API_KEY_REQUIRED');
  }

  try {
    const apiKeyRecord = await apiKeyService.validateApiKey(apiKey);

    req.apiKey = {
      id: apiKeyRecord.id,
      userId: apiKeyRecord.user_id,
      domainId: apiKeyRecord.domain_id,
      domainName: apiKeyRecord.domain_name,
      keyPrefix: apiKeyRecord.key_prefix,
    };

    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { authenticateApiKey };
