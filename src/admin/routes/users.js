/**
 * Admin User Routes
 * Role-based access: write actions restricted to super_admin/support.
 */

const { Router } = require('express');
const { requireRole } = require('../middleware/requireRole');
const ctrl = require('../controllers/userController');
const planCtrl = require('../controllers/planController');

const router = Router();

// Read — all admin roles
router.get('/', ctrl.listUsers);
router.get('/:id', ctrl.getUser);

// Write — super_admin + support only
router.post('/:id/suspend', requireRole('super_admin', 'support'), ctrl.suspendUser);
router.post('/:id/activate', requireRole('super_admin', 'support'), ctrl.activateUser);

// Plan management — super_admin only
router.post('/:id/change-plan', requireRole('super_admin'), ctrl.changePlan);
router.post('/:id/assign-plan', requireRole('super_admin'), planCtrl.assignPlan);
router.post('/:id/extend-plan', requireRole('super_admin'), planCtrl.extendPlan);

module.exports = router;
