/**
 * Admin User Controller
 */
const adminUserService = require('../services/adminUserService');
const { success } = require('../../utils/response');

const listUsers = async (req, res, next) => {
  try {
    const { limit, offset, status, search } = req.query;
    const result = await adminUserService.listUsers({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      status, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getUser = async (req, res, next) => {
  try {
    const result = await adminUserService.getUserById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

const suspendUser = async (req, res, next) => {
  try {
    const result = await adminUserService.suspendUser(req.params.id, req.adminIp);
    return success(res, { message: 'User suspended.', user: result });
  } catch (err) { next(err); }
};

const activateUser = async (req, res, next) => {
  try {
    const result = await adminUserService.activateUser(req.params.id, req.adminIp);
    return success(res, { message: 'User activated.', user: result });
  } catch (err) { next(err); }
};

const changePlan = async (req, res, next) => {
  try {
    const { planId } = req.body;
    if (!planId) {return next(new (require('../../middleware/errorHandler').AppError)('planId is required.', 400, 'VALIDATION_ERROR'));}
    const result = await adminUserService.changePlan(req.params.id, planId, req.adminIp);
    return success(res, { message: 'Plan changed.', ...result });
  } catch (err) { next(err); }
};

module.exports = { listUsers, getUser, suspendUser, activateUser, changePlan };
