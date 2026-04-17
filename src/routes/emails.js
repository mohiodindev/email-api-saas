/**
 * Email Routes
 * POST /send-email — Send an email (API key auth)
 * GET /emails — List email logs (API key auth)
 * GET /emails/:logId — Get email log details (API key auth)
 */

const { Router } = require('express');
const emailController = require('../controllers/emailController');
const { authenticateApiKey } = require('../middleware/apiKeyAuth');
const { rateLimitPerSecond } = require('../middleware/rateLimiter');
const { requireActivePlanForApiKey } = require('../middleware/planCheck.middleware');
const { validateSendEmail, validateListLogs, validateLogId } = require('../validators/emailValidator');

const router = Router();

// All routes require API key authentication
router.use(authenticateApiKey);

// Send email — plan check + rate limit enforced BEFORE validation and queueing
router.post('/send-email', requireActivePlanForApiKey, rateLimitPerSecond, validateSendEmail, emailController.sendEmail);

// Email logs
router.get('/emails', validateListLogs, emailController.listEmailLogs);
router.get('/emails/:logId', validateLogId, emailController.getEmailLog);

module.exports = router;
