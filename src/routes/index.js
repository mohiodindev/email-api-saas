const express = require('express');
const authRoutes = require('./auth');
const domainRoutes = require('./domains');
const apiKeyRoutes = require('./apiKeys');
const emailRoutes = require('./emails');

const router = express.Router();

/**
 * Health check endpoint
 * GET /api/v1/health
 */
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
    },
  });
});

// ─── Route Modules ─────────────────────────────────────────────
router.use('/auth', authRoutes);
router.use('/domains', domainRoutes);
router.use('/api-keys', apiKeyRoutes);
router.use('/', emailRoutes);

/**
 * Route modules to be registered in subsequent phases:
 *
 * router.use('/analytics', analyticsRoutes); // Phase 7
 */

module.exports = router;
