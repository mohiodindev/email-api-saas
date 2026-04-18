const { Router } = require('express');
const ctrl = require('../controllers/systemController');
const router = Router();

router.get('/health', ctrl.getHealth);
router.get('/audit-logs', ctrl.getAuditLogs);

module.exports = router;
