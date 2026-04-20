/**
 * Admin Provider Routes
 * Read: all admin roles. Write: super_admin + support.
 */

const { Router } = require('express');
const { requireRole } = require('../middleware/requireRole');
const ctrl = require('../controllers/providerController');

const router = Router();

router.get('/', ctrl.listProviders);
router.get('/:id', ctrl.getProvider);
router.post('/:id/suspend', requireRole('super_admin', 'support'), ctrl.suspendProvider);
router.post('/:id/activate', requireRole('super_admin', 'support'), ctrl.activateProvider);
router.post('/:id/reset-failures', requireRole('super_admin', 'support'), ctrl.resetFailures);

module.exports = router;
