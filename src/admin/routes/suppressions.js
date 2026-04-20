/**
 * Admin Suppression List Routes
 * Read: all admin roles. Write: super_admin + support.
 */

const { Router } = require('express');
const { requireRole } = require('../middleware/requireRole');
const ctrl = require('../controllers/suppressionController');

const router = Router();

router.get('/', ctrl.listSuppressions);
router.get('/:id', ctrl.getSuppression);
router.post('/', requireRole('super_admin', 'support'), ctrl.addSuppression);
router.delete('/:id', requireRole('super_admin', 'support'), ctrl.removeSuppression);
router.post('/bulk-remove', requireRole('super_admin'), ctrl.bulkRemove);

module.exports = router;
