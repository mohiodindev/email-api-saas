const express = require('express');
const authRoutes = require('./auth');
const domainRoutes = require('./domains');
const apiKeyRoutes = require('./apiKeys');
const emailRoutes = require('./emails');
const analyticsRoutes = require('./analytics');
const webhookRoutes = require('./webhooks');
const mailboxRoutes = require('./mailboxes');
const contactRoutes = require('./contacts');
const organizationRoutes = require('./organizations');
const emailValidationRoutes = require('./emailValidation');
const bounceWebhookRoutes = require('./bounceWebhooks');
const billingRoutes = require('./billing');
const inboundRoutes = require('./inbound');
const { publicRouter: trackingPublic, tenantRouter: trackingTenant } = require('./tracking');
const { checkHealth } = require('../controllers/healthController');
const { handleUnsubscribe } = require('../controllers/unsubscribeController');
const { authenticate } = require('../middleware/auth');
const { authenticateApiKey } = require('../middleware/apiKeyAuth');
const bounceCtrl = require('../controllers/bounceWebhookController');
const billingCtrl = require('../controllers/billingController');

const router = express.Router();

/**
 * Health check endpoint with dependency checks (DB, Redis)
 * GET /api/v1/health
 */
router.get('/health', checkHealth);

/**
 * Unsubscribe endpoint (public — accessed from email links)
 * GET/POST /api/v1/unsubscribe/:emailLogId
 */
router.get('/unsubscribe/:emailLogId', handleUnsubscribe);
router.post('/unsubscribe/:emailLogId', handleUnsubscribe);

// Public tracking endpoints (no auth): /t/open/:id and /t/click/:slug
router.use('/t', trackingPublic);

// ─── Route Modules ─────────────────────────────────────────────
router.use('/auth', authRoutes);
router.use('/domains', domainRoutes);
router.use('/api-keys', apiKeyRoutes);

// Bounce webhook endpoints (public — provider-signed)
// MUST be before webhookRoutes which has router.use(authenticate) inside
router.use('/webhooks', bounceWebhookRoutes);

// Tenant webhook management (JWT auth — has router.use(authenticate) inside)
router.use('/webhooks', webhookRoutes);

router.use('/mailboxes', mailboxRoutes);
router.use('/contacts', contactRoutes);

// ─── New Modules (must be BEFORE catch-all '/' mounts) ───────

// Organizations / Teams (JWT auth)
router.use('/organizations', authenticate, organizationRoutes);

// Email validation (API key auth)
router.use('/validate', authenticateApiKey, emailValidationRoutes);

// Bounce events (JWT auth — tenant-facing)
router.get('/bounces', authenticate, bounceCtrl.listBounces);
router.get('/bounces/stats', authenticate, bounceCtrl.getBounceStats);

// Billing webhook (public — Stripe-signed) — MUST be before /billing JWT guard
router.post('/billing/webhook', billingCtrl.handleWebhook);

// Billing (JWT auth)
router.use('/billing', authenticate, billingRoutes);

// Inbound email parsing (API key auth)
router.use('/inbound', authenticateApiKey, inboundRoutes);

// ─── Catch-all '/' mounts (match all remaining paths) ───────
router.use('/', analyticsRoutes);
router.use('/', emailRoutes);
// Tenant-scoped tracking endpoint (API-key auth): /emails/:logId/tracking
router.use('/', trackingTenant);

module.exports = router;
