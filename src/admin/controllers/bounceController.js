/**
 * Admin Bounce Events Controller
 */
const adminBounceService = require('../services/adminBounceService');
const { success } = require('../../utils/response');

const listBounceEvents = async (req, res, next) => {
  try {
    const { limit, offset, userId, bounceType, provider, email, search } = req.query;
    const result = await adminBounceService.listBounceEvents({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      userId, bounceType, provider, email, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getBounceEvent = async (req, res, next) => {
  try {
    const result = await adminBounceService.getBounceEventById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

const getBounceStats = async (req, res, next) => {
  try {
    const { days } = req.query;
    const result = await adminBounceService.getBounceStats({
      days: days ? parseInt(days, 10) : 30,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

module.exports = { listBounceEvents, getBounceEvent, getBounceStats };
