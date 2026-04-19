/**
 * Admin API Key Routes
 * Role-based access: revoke for support+, regenerate for super_admin only.
 */

const { Router } = require('express');
const { requireRole } = require('../middleware/requireRole');
const ctrl = require('../controllers/apiKeyController');

const router = Router();

router.get('/', ctrl.listApiKeys);
router.post('/:id/revoke', requireRole('super_admin', 'support'), ctrl.revokeApiKey);
router.post('/:id/regenerate', requireRole('super_admin'), ctrl.regenerateApiKey);

module.exports = router;
