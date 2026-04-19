/**
 * Billing Controller
 *
 * Endpoints:
 *   POST /api/v1/billing/checkout          Create Stripe checkout session
 *   POST /api/v1/billing/portal            Create Stripe billing portal session
 *   GET  /api/v1/billing/subscription      Get active subscription
 *   GET  /api/v1/billing/subscriptions     List all subscriptions
 *   POST /api/v1/billing/cancel            Cancel subscription at period end
 *   GET  /api/v1/billing/invoices          List invoices
 *   GET  /api/v1/billing/usage             Get usage records
 *   GET  /api/v1/billing/usage/summary     Get usage summary
 *   GET  /api/v1/billing/usage/current     Get current month usage
 *   POST /api/v1/billing/webhook           Stripe webhook (public)
 */

const billingService = require('../services/billingService');
const { AppError } = require('../middleware/errorHandler');

const createCheckout = async (req, res, next) => {
  try {
    const { priceId, successUrl, cancelUrl } = req.body;
    if (!priceId) {throw new AppError('priceId is required.', 400, 'VALIDATION_ERROR');}
    const result = await billingService.createCheckoutSession(req.user, {
      priceId, successUrl, cancelUrl,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

const createPortal = async (req, res, next) => {
  try {
    const { returnUrl } = req.body;
    const result = await billingService.createPortalSession(req.user, { returnUrl });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

const getSubscription = async (req, res, next) => {
  try {
    const sub = await billingService.getSubscription(req.user.id);
    res.json({ success: true, data: sub });
  } catch (err) { next(err); }
};

const listSubscriptions = async (req, res, next) => {
  try {
    const subs = await billingService.listSubscriptions(req.user.id);
    res.json({ success: true, data: subs });
  } catch (err) { next(err); }
};

const cancelSubscription = async (req, res, next) => {
  try {
    const sub = await billingService.cancelSubscription(req.user.id);
    res.json({ success: true, data: sub, message: 'Subscription will cancel at period end.' });
  } catch (err) { next(err); }
};

const listInvoices = async (req, res, next) => {
  try {
    const { limit = 20, offset = 0 } = req.query;
    const invoices = await billingService.listInvoices(req.user.id, {
      limit: Math.min(parseInt(limit, 10) || 20, 100),
      offset: parseInt(offset, 10) || 0,
    });
    res.json({ success: true, data: invoices });
  } catch (err) { next(err); }
};

const getUsage = async (req, res, next) => {
  try {
    const { start_date, end_date } = req.query;
    const usage = await billingService.getUsage(req.user.id, {
      startDate: start_date,
      endDate: end_date,
    });
    res.json({ success: true, data: usage });
  } catch (err) { next(err); }
};

const getUsageSummary = async (req, res, next) => {
  try {
    const { start_date, end_date } = req.query;
    const summary = await billingService.getUsageSummary(req.user.id, {
      startDate: start_date,
      endDate: end_date,
    });
    res.json({ success: true, data: summary });
  } catch (err) { next(err); }
};

const getCurrentMonthUsage = async (req, res, next) => {
  try {
    const usage = await billingService.getCurrentMonthUsage(req.user.id);
    res.json({ success: true, data: usage });
  } catch (err) { next(err); }
};

const handleWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['stripe-signature'];
    if (!signature) {
      throw new AppError('Missing stripe-signature header.', 400, 'MISSING_SIGNATURE');
    }
    // req.rawBody must be the raw body buffer (set up in Express middleware)
    const rawBody = req.rawBody || req.body;
    const result = await billingService.handleStripeWebhook(rawBody, signature);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

module.exports = {
  createCheckout,
  createPortal,
  getSubscription,
  listSubscriptions,
  cancelSubscription,
  listInvoices,
  getUsage,
  getUsageSummary,
  getCurrentMonthUsage,
  handleWebhook,
};
