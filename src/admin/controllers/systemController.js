/**
 * Admin System Controller
 */
const adminSystemService = require('../services/adminSystemService');
const auditService = require('../services/auditService');
const { success } = require('../../utils/response');

const getHealth = async (req, res, next) => {
  try {
    const result = await adminSystemService.getSystemHealth();
    const statusCode = result.status === 'healthy' ? 200 : 503;
    return res.status(statusCode).json({ success: true, data: result });
  } catch (err) { next(err); }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const { limit, offset, action, targetType } = req.query;
    const result = await auditService.getAuditLogs({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      action, targetType,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

module.exports = { getHealth, getAuditLogs };
