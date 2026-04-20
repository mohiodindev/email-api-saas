/**
 * Admin Stats Dashboard Routes
 * Read-only: all admin roles can view aggregate stats.
 */

const { Router } = require('express');
const ctrl = require('../controllers/statsController');

const router = Router();

router.get('/overview', ctrl.getSystemStats);
router.get('/daily-volume', ctrl.getDailyVolume);
router.get('/top-senders', ctrl.getTopSenders);

module.exports = router;
