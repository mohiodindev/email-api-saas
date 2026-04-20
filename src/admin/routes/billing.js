/**
 * Admin Billing Routes
 * Read-only: all admin roles can view billing data.
 */

const { Router } = require('express');
const ctrl = require('../controllers/billingController');

const router = Router();

router.get('/stats', ctrl.getBillingStats);
router.get('/subscriptions', ctrl.listSubscriptions);
router.get('/subscriptions/:id', ctrl.getSubscription);
router.get('/invoices', ctrl.listInvoices);
router.get('/usage/:userId', ctrl.getUserUsage);

module.exports = router;
