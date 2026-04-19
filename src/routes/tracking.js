/**
 * Public tracking routes — no auth (hit directly by mail clients).
 *
 * GET  /api/v1/t/open/:emailLogId(.gif)   1x1 pixel; records an open event
 * GET  /api/v1/t/click/:slug              302 to the original URL
 *
 * Plus an authenticated endpoint for tenants to fetch events per log:
 * GET  /api/v1/emails/:logId/tracking     list tracking events (API key auth)
 */

const express = require('express');
const controller = require('../controllers/trackingController');
const { authenticateApiKey } = require('../middleware/apiKeyAuth');

const publicRouter = express.Router();

// Pixel path allows both `/:id` and `/:id.gif` — the controller strips the suffix.
publicRouter.get('/open/:emailLogId', controller.openPixel);
publicRouter.get('/click/:slug', controller.clickRedirect);

const tenantRouter = express.Router();
tenantRouter.use(authenticateApiKey);
tenantRouter.get('/emails/:logId/tracking', controller.listEventsForLog);

module.exports = { publicRouter, tenantRouter };
