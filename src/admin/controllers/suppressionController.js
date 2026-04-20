/**
 * Admin Suppression List Controller
 */
const adminSuppressionService = require('../services/adminSuppressionService');
const { success, created } = require('../../utils/response');
const { AppError } = require('../../middleware/errorHandler');

const listSuppressions = async (req, res, next) => {
  try {
    const { limit, offset, reason, search } = req.query;
    const result = await adminSuppressionService.listSuppressions({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      reason, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getSuppression = async (req, res, next) => {
  try {
    const result = await adminSuppressionService.getSuppressionById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

const addSuppression = async (req, res, next) => {
  try {
    const { email, reason, source } = req.body;
    if (!email) { return next(new AppError('email is required.', 400, 'VALIDATION_ERROR')); }
    const result = await adminSuppressionService.addSuppression(
      { email, reason, source }, req.adminIp,
    );
    return created(res, { message: 'Email suppressed.', suppression: result });
  } catch (err) { next(err); }
};

const removeSuppression = async (req, res, next) => {
  try {
    const result = await adminSuppressionService.removeSuppression(req.params.id, req.adminIp);
    return success(res, { message: 'Email unsuppressed.', suppression: result });
  } catch (err) { next(err); }
};

const bulkRemove = async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids)) { return next(new AppError('ids array is required.', 400, 'VALIDATION_ERROR')); }
    const result = await adminSuppressionService.bulkRemove(ids, req.adminIp);
    return success(res, { message: 'Suppressions removed.', ...result });
  } catch (err) { next(err); }
};

module.exports = { listSuppressions, getSuppression, addSuppression, removeSuppression, bulkRemove };
