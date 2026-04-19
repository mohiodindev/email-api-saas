/**
 * Admin Domain Routes
 * Role-based access: write actions restricted.
 */

const { Router } = require('express');
const { requireRole } = require('../middleware/requireRole');
const ctrl = require('../controllers/domainController');

const router = Router();

router.get('/', ctrl.listDomains);
router.post('/:id/verify-force', requireRole('super_admin', 'support'), ctrl.forceVerify);
router.post('/:id/suspend', requireRole('super_admin', 'support'), ctrl.suspendDomain);

module.exports = router;
