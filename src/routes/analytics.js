/**
 * Analytics Routes
 * GET /api/v1/analytics/*  — Email analytics (API key auth)
 * POST /api/v1/webhooks/*  — Status update webhooks (HMAC-authenticated)
 */

const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const { authenticateApiKey } = require('../middleware/apiKeyAuth');
const { authenticateWebhook } = require('../middleware/webhookAuth');
const { validateDateRange, validateHourlyDate, validateWebhook } = require('../validators/analyticsValidator');

const router = express.Router();

// ─── Analytics (API key protected) ──────────────────────────
router.get('/analytics/overview', authenticateApiKey, validateDateRange, analyticsController.getOverview);
router.get('/analytics/daily', authenticateApiKey, validateDateRange, analyticsController.getDailyStats);
router.get('/analytics/domains', authenticateApiKey, validateDateRange, analyticsController.getDomainStats);
router.get('/analytics/usage', authenticateApiKey, analyticsController.getUsageStats);
router.get('/analytics/activity', authenticateApiKey, analyticsController.getRecentActivity);
router.get('/analytics/hourly', authenticateApiKey, validateHourlyDate, analyticsController.getHourlyDistribution);

// ─── Webhooks (HMAC-SHA256 authenticated) ───────────────────
router.post('/webhooks/email-status', authenticateWebhook, validateWebhook, analyticsController.processWebhook);

module.exports = router;
