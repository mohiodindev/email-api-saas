/**
 * Billing Routes
 *
 * JWT-authenticated endpoints:
 *   POST /checkout          Create Stripe checkout session
 *   POST /portal            Create billing portal session
 *   GET  /subscription      Get active subscription
 *   GET  /subscriptions     List all subscriptions
 *   POST /cancel            Cancel subscription at period end
 *   GET  /invoices          List invoices
 *   GET  /usage             Get usage records (daily)
 *   GET  /usage/summary     Get usage summary (totals)
 *   GET  /usage/current     Get current month usage
 *
 * Public (Stripe-signed):
 *   POST /webhook           Stripe webhook handler
 */

const { Router } = require('express');
const ctrl = require('../controllers/billingController');

const router = Router();

// Stripe webhook must be BEFORE any body-parsing middleware
// so we get the raw body for signature verification.
// This route is mounted separately in app.js with express.raw()
// Here we define the authenticated routes only.

router.post('/checkout', ctrl.createCheckout);
router.post('/portal', ctrl.createPortal);
router.get('/subscription', ctrl.getSubscription);
router.get('/subscriptions', ctrl.listSubscriptions);
router.post('/cancel', ctrl.cancelSubscription);
router.get('/invoices', ctrl.listInvoices);
router.get('/usage', ctrl.getUsage);
router.get('/usage/summary', ctrl.getUsageSummary);
router.get('/usage/current', ctrl.getCurrentMonthUsage);

module.exports = router;
