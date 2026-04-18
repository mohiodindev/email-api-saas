const express = require('express');
const authRoutes = require('./auth');
const domainRoutes = require('./domains');
const apiKeyRoutes = require('./apiKeys');
const emailRoutes = require('./emails');
const analyticsRoutes = require('./analytics');
const { checkHealth } = require('../controllers/healthController');
const { handleUnsubscribe } = require('../controllers/unsubscribeController');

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

// ─── Route Modules ─────────────────────────────────────────────
router.use('/auth', authRoutes);
router.use('/domains', domainRoutes);
router.use('/api-keys', apiKeyRoutes);
router.use('/', analyticsRoutes);
router.use('/', emailRoutes);

module.exports = router;
