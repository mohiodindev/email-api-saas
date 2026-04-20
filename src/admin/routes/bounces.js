/**
 * Admin Bounce Events Routes
 * Read-only: all admin roles can view bounce events and stats.
 */

const { Router } = require('express');
const ctrl = require('../controllers/bounceController');

const router = Router();

router.get('/', ctrl.listBounceEvents);
router.get('/stats', ctrl.getBounceStats);
router.get('/:id', ctrl.getBounceEvent);

module.exports = router;
