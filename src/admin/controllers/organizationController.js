/**
 * Admin Organization Controller
 */
const adminOrgService = require('../services/adminOrganizationService');
const { success } = require('../../utils/response');

const listOrganizations = async (req, res, next) => {
  try {
    const { limit, offset, status, search } = req.query;
    const result = await adminOrgService.listOrganizations({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      status, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getOrganization = async (req, res, next) => {
  try {
    const result = await adminOrgService.getOrganizationById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

const suspendOrganization = async (req, res, next) => {
  try {
    const result = await adminOrgService.suspendOrganization(req.params.id, req.adminIp);
    return success(res, { message: 'Organization suspended.', organization: result });
  } catch (err) { next(err); }
};

const activateOrganization = async (req, res, next) => {
  try {
    const result = await adminOrgService.activateOrganization(req.params.id, req.adminIp);
    return success(res, { message: 'Organization activated.', organization: result });
  } catch (err) { next(err); }
};

const removeMember = async (req, res, next) => {
  try {
    const result = await adminOrgService.removeMember(req.params.id, req.params.memberId, req.adminIp);
    return success(res, { message: 'Member removed.', member: result });
  } catch (err) { next(err); }
};

module.exports = { listOrganizations, getOrganization, suspendOrganization, activateOrganization, removeMember };
