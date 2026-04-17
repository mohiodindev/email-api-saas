/**
 * API Key Routes
 * All routes require authentication (Bearer JWT)
 *
 * POST   /api/v1/api-keys           - Create a new API key
 * GET    /api/v1/api-keys           - List all API keys
 * GET    /api/v1/api-keys/:keyId    - Get API key details
 * DELETE /api/v1/api-keys/:keyId    - Revoke an API key
 */

const express = require('express');
const apiKeyController = require('../controllers/apiKeyController');
const { authenticate } = require('../middleware/auth');
const { requireActivePlan } = require('../middleware/planCheck.middleware');
const {
  validateCreateApiKey,
  validateKeyId,
} = require('../validators/apiKeyValidator');

const router = express.Router();

// All API key routes require authentication
router.use(authenticate);

// API Key CRUD
router.post('/', requireActivePlan, validateCreateApiKey, apiKeyController.createApiKey);
router.get('/', apiKeyController.listApiKeys);
router.get('/:keyId', validateKeyId, apiKeyController.getApiKey);
router.delete('/:keyId', validateKeyId, apiKeyController.revokeApiKey);

module.exports = router;
