/**
 * Admin Auth Routes
 * Login is public. Logout + me require admin authentication.
 */

const { Router } = require('express');
const { adminAuth } = require('../middleware/adminAuth');
const ctrl = require('../controllers/adminAuthController');

const router = Router();

// Public — no admin auth required
router.post('/login', ctrl.login);

// Protected — requires admin auth (JWT or secret)
router.post('/logout', adminAuth, ctrl.logout);
router.get('/me', adminAuth, ctrl.getMe);

module.exports = router;
