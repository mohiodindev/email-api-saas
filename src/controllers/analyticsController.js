/**
 * Analytics Controller
 * Handles HTTP request/response for analytics and webhook endpoints
 */

const analyticsService = require('../services/analyticsService');
const { success } = require('../utils/response');

const getOverview = async (req, res, next) => {
  try {
    const { startDate, endDate, domainId } = req.query;
    const overview = await analyticsService.getOverview(req.apiKey.userId, { startDate, endDate, domainId });
    return success(res, { overview });
  } catch (err) {
    next(err);
  }
};

const getDailyStats = async (req, res, next) => {
  try {
    const { startDate, endDate, domainId, days } = req.query;
    const stats = await analyticsService.getDailyStats(req.apiKey.userId, {
      startDate,
      endDate,
      domainId,
      days: days ? parseInt(days, 10) : undefined,
    });
    return success(res, { stats });
  } catch (err) {
    next(err);
  }
};

const getDomainStats = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const domains = await analyticsService.getDomainStats(req.apiKey.userId, { startDate, endDate });
    return success(res, { domains });
  } catch (err) {
    next(err);
  }
};

const getUsageStats = async (req, res, next) => {
  try {
    const usage = await analyticsService.getUsageStats(req.apiKey.userId);
    return success(res, { usage });
  } catch (err) {
    next(err);
  }
};

const getRecentActivity = async (req, res, next) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 10;
    const activity = await analyticsService.getRecentActivity(req.apiKey.userId, limit);
    return success(res, { activity });
  } catch (err) {
    next(err);
  }
};

const getHourlyDistribution = async (req, res, next) => {
  try {
    const { date } = req.query;
    const hours = await analyticsService.getHourlyDistribution(req.apiKey.userId, date);
    return success(res, { hours });
  } catch (err) {
    next(err);
  }
};

const processWebhook = async (req, res, next) => {
  try {
    const { messageId, status, smtpResponse, errorMessage } = req.body;
    const result = await analyticsService.processWebhook({ messageId, status, smtpResponse, errorMessage });
    return success(res, {
      message: 'Email status updated successfully.',
      emailLog: result,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getOverview,
  getDailyStats,
  getDomainStats,
  getUsageStats,
  getRecentActivity,
  getHourlyDistribution,
  processWebhook,
};
