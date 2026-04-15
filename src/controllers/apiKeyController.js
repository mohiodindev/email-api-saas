/**
 * API Key Controller
 * Handles HTTP request/response for API key management endpoints
 */

const apiKeyService = require('../services/apiKeyService');
const { success, created } = require('../utils/response');

const createApiKey = async (req, res, next) => {
  try {
    const { domainId, keyName, expiresAt } = req.body;
    const result = await apiKeyService.createApiKey(req.user.id, {
      domainId,
      keyName,
      expiresAt,
    });

    return created(res, {
      message: 'API key created successfully. Save this key — it will not be shown again.',
      apiKey: result.apiKey,
      rawKey: result.rawKey,
    });
  } catch (err) {
    next(err);
  }
};

const listApiKeys = async (req, res, next) => {
  try {
    const apiKeys = await apiKeyService.listApiKeys(req.user.id);

    return success(res, { apiKeys });
  } catch (err) {
    next(err);
  }
};

const getApiKey = async (req, res, next) => {
  try {
    const apiKey = await apiKeyService.getApiKey(req.user.id, req.params.keyId);

    return success(res, { apiKey });
  } catch (err) {
    next(err);
  }
};

const revokeApiKey = async (req, res, next) => {
  try {
    const apiKey = await apiKeyService.revokeApiKey(req.user.id, req.params.keyId);

    return success(res, {
      message: 'API key revoked successfully.',
      apiKey,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createApiKey,
  listApiKeys,
  getApiKey,
  revokeApiKey,
};
