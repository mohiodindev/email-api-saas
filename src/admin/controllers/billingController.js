/**
 * Admin Billing Controller
 */
const adminBillingService = require('../services/adminBillingService');
const { success } = require('../../utils/response');

const listSubscriptions = async (req, res, next) => {
  try {
    const { limit, offset, status, userId, search } = req.query;
    const result = await adminBillingService.listSubscriptions({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      status, userId, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getSubscription = async (req, res, next) => {
  try {
    const result = await adminBillingService.getSubscriptionById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

const listInvoices = async (req, res, next) => {
  try {
    const { limit, offset, userId, status, search } = req.query;
    const result = await adminBillingService.listInvoices({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      userId, status, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getUserUsage = async (req, res, next) => {
  try {
    const { limit, offset } = req.query;
    const result = await adminBillingService.getUserUsage(req.params.userId, {
      limit: limit ? parseInt(limit, 10) : 30,
      offset: offset ? parseInt(offset, 10) : 0,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getBillingStats = async (_req, res, next) => {
  try {
    const result = await adminBillingService.getBillingStats();
    return success(res, result);
  } catch (err) { next(err); }
};

module.exports = { listSubscriptions, getSubscription, listInvoices, getUserUsage, getBillingStats };
