/**
 * Admin Domain Controller
 */
const adminDomainService = require('../services/adminDomainService');
const { success } = require('../../utils/response');

const listDomains = async (req, res, next) => {
  try {
    const { limit, offset, userId, status } = req.query;
    const result = await adminDomainService.listDomains({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      userId, status,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const forceVerify = async (req, res, next) => {
  try {
    const result = await adminDomainService.forceVerify(req.params.id, req.adminIp);
    return success(res, { message: 'Domain force-verified.', domain: result });
  } catch (err) { next(err); }
};

const suspendDomain = async (req, res, next) => {
  try {
    const result = await adminDomainService.suspendDomain(req.params.id, req.adminIp);
    return success(res, { message: 'Domain suspended.', domain: result });
  } catch (err) { next(err); }
};

module.exports = { listDomains, forceVerify, suspendDomain };
