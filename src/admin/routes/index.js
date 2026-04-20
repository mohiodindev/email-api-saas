/**
 * Admin Routes Index
 * Aggregates all admin route modules under /api/v1/admin.
 * Auth routes are partially public (login). All others require admin auth.
 * Role-based restrictions applied per-route in sub-routers.
 */

const { Router } = require('express');
const { adminAuth } = require('../middleware/adminAuth');
// requireRole is used in sub-routers, not at the top level
// const { requireRole } = require('../middleware/requireRole');

const authRoutes = require('./auth');
const userRoutes = require('./users');
const systemRoutes = require('./system');
const emailRoutes = require('./emails');
const domainRoutes = require('./domains');
const apiKeyRoutes = require('./apiKeys');
const planRoutes = require('./plans');
const suppressionRoutes = require('./suppressions');
const bounceRoutes = require('./bounces');
const organizationRoutes = require('./organizations');
const billingRoutes = require('./billing');
const mailboxRoutes = require('./mailboxes');
const providerRoutes = require('./providers');
const statsRoutes = require('./stats');

const router = Router();

// Auth routes (login is public — handled inside auth router)
router.use('/auth', authRoutes);

// All routes below require admin authentication (secret OR JWT)
router.use(adminAuth);

router.use('/users', userRoutes);
router.use('/system', systemRoutes);
router.use('/emails', emailRoutes);
router.use('/domains', domainRoutes);
router.use('/api-keys', apiKeyRoutes);
router.use('/plans', planRoutes);
router.use('/suppressions', suppressionRoutes);
router.use('/bounces', bounceRoutes);
router.use('/organizations', organizationRoutes);
router.use('/billing', billingRoutes);
router.use('/mailboxes', mailboxRoutes);
router.use('/providers', providerRoutes);
router.use('/stats', statsRoutes);

module.exports = router;
