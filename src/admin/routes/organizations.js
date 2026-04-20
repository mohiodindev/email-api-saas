/**
 * Admin Organization Routes
 * Read: all admin roles. Write: super_admin + support.
 */

const { Router } = require('express');
const { requireRole } = require('../middleware/requireRole');
const ctrl = require('../controllers/organizationController');

const router = Router();

router.get('/', ctrl.listOrganizations);
router.get('/:id', ctrl.getOrganization);
router.post('/:id/suspend', requireRole('super_admin', 'support'), ctrl.suspendOrganization);
router.post('/:id/activate', requireRole('super_admin', 'support'), ctrl.activateOrganization);
router.delete('/:id/members/:memberId', requireRole('super_admin'), ctrl.removeMember);

module.exports = router;
