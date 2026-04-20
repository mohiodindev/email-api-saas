/**
 * Admin Provider Controller
 */
const adminProviderService = require('../services/adminProviderService');
const { success } = require('../../utils/response');

const listProviders = async (req, res, next) => {
  try {
    const { limit, offset, type, status, search } = req.query;
    const result = await adminProviderService.listProviders({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      type, status, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getProvider = async (req, res, next) => {
  try {
    const result = await adminProviderService.getProviderById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

const suspendProvider = async (req, res, next) => {
  try {
    const result = await adminProviderService.suspendProvider(req.params.id, req.adminIp);
    return success(res, { message: 'Provider suspended.', provider: result });
  } catch (err) { next(err); }
};

const activateProvider = async (req, res, next) => {
  try {
    const result = await adminProviderService.activateProvider(req.params.id, req.adminIp);
    return success(res, { message: 'Provider activated.', provider: result });
  } catch (err) { next(err); }
};

const resetFailures = async (req, res, next) => {
  try {
    const result = await adminProviderService.resetFailures(req.params.id, req.adminIp);
    return success(res, { message: 'Failure count reset.', provider: result });
  } catch (err) { next(err); }
};

module.exports = { listProviders, getProvider, suspendProvider, activateProvider, resetFailures };
