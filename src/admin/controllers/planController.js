/**
 * Admin Plan Controller
 */
const adminPlanService = require('../services/adminPlanService');
const { success } = require('../../utils/response');
const { AppError } = require('../../middleware/errorHandler');

const listPlans = async (req, res, next) => {
  try {
    const plans = await adminPlanService.listPlans();
    return success(res, { plans });
  } catch (err) { next(err); }
};

const assignPlan = async (req, res, next) => {
  try {
    const { planId } = req.body;
    if (!planId) {return next(new AppError('planId is required.', 400, 'VALIDATION_ERROR'));}
    const result = await adminPlanService.assignPlan(req.params.id, planId, req.adminIp);
    return success(res, { message: 'Plan assigned.', ...result });
  } catch (err) { next(err); }
};

const extendPlan = async (req, res, next) => {
  try {
    const { days } = req.body;
    if (!days) {return next(new AppError('days is required.', 400, 'VALIDATION_ERROR'));}
    const result = await adminPlanService.extendPlan(req.params.id, parseInt(days, 10), req.adminIp);
    return success(res, { message: 'Plan extended.', userPlan: result });
  } catch (err) { next(err); }
};

module.exports = { listPlans, assignPlan, extendPlan };
