/**
 * Admin API Key Controller
 */
const adminApiKeyService = require('../services/adminApiKeyService');
const { success } = require('../../utils/response');

const listApiKeys = async (req, res, next) => {
  try {
    const { limit, offset, userId, status } = req.query;
    const result = await adminApiKeyService.listApiKeys({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      userId, status,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const revokeApiKey = async (req, res, next) => {
  try {
    const result = await adminApiKeyService.revokeApiKey(req.params.id, req.adminIp);
    return success(res, { message: 'API key revoked.', apiKey: result });
  } catch (err) { next(err); }
};

const regenerateApiKey = async (req, res, next) => {
  try {
    const result = await adminApiKeyService.regenerateApiKey(req.params.id, req.adminIp);
    return success(res, { message: 'API key regenerated.', ...result });
  } catch (err) { next(err); }
};

module.exports = { listApiKeys, revokeApiKey, regenerateApiKey };
