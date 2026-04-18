/**
 * Admin Email Controller
 */
const adminEmailService = require('../services/adminEmailService');
const { success } = require('../../utils/response');

const listEmails = async (req, res, next) => {
  try {
    const { limit, offset, status, domainId, userId } = req.query;
    const result = await adminEmailService.listEmails({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      status, domainId, userId,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getEmail = async (req, res, next) => {
  try {
    const result = await adminEmailService.getEmailById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

module.exports = { listEmails, getEmail };
