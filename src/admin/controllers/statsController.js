/**
 * Admin Stats Dashboard Controller
 */
const adminStatsService = require('../services/adminStatsService');
const { success } = require('../../utils/response');

const getSystemStats = async (_req, res, next) => {
  try {
    const result = await adminStatsService.getSystemStats();
    return success(res, result);
  } catch (err) { next(err); }
};

const getDailyVolume = async (req, res, next) => {
  try {
    const { days } = req.query;
    const result = await adminStatsService.getDailyVolume({
      days: days ? parseInt(days, 10) : 30,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getTopSenders = async (req, res, next) => {
  try {
    const { limit, days } = req.query;
    const result = await adminStatsService.getTopSenders({
      limit: limit ? parseInt(limit, 10) : 10,
      days: days ? parseInt(days, 10) : 30,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

module.exports = { getSystemStats, getDailyVolume, getTopSenders };
