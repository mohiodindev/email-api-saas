/**
 * Admin Mailbox Routes
 * Read: all admin roles. Write: super_admin + support.
 */

const { Router } = require('express');
const { requireRole } = require('../middleware/requireRole');
const ctrl = require('../controllers/mailboxController');

const router = Router();

router.get('/', ctrl.listMailboxes);
router.get('/:id', ctrl.getMailbox);
router.post('/:id/suspend', requireRole('super_admin', 'support'), ctrl.suspendMailbox);
router.post('/:id/activate', requireRole('super_admin', 'support'), ctrl.activateMailbox);
router.patch('/:id/quota', requireRole('super_admin'), ctrl.updateQuota);

module.exports = router;
