/**
 * Domain Controller
 * Handles HTTP request/response for domain management endpoints
 */

const domainService = require('../services/domainService');
const { success, created } = require('../utils/response');

const addDomain = async (req, res, next) => {
  try {
    const { domainName } = req.body;
    const result = await domainService.addDomain(req.user.id, domainName);

    return created(res, {
      message: 'Domain added successfully. Please configure the DNS records shown below.',
      domain: result.domain,
      dnsRecords: result.dnsRecords,
    });
  } catch (err) {
    next(err);
  }
};

const listDomains = async (req, res, next) => {
  try {
    const domains = await domainService.listDomains(req.user.id);

    return success(res, { domains });
  } catch (err) {
    next(err);
  }
};

const getDomain = async (req, res, next) => {
  try {
    const domain = await domainService.getDomain(req.user.id, req.params.domainId);

    return success(res, { domain });
  } catch (err) {
    next(err);
  }
};

const verifyDomain = async (req, res, next) => {
  try {
    const domain = await domainService.verifyDomain(req.user.id, req.params.domainId);

    return success(res, {
      message: 'Domain verified successfully.',
      domain,
    });
  } catch (err) {
    next(err);
  }
};

const checkDnsRecords = async (req, res, next) => {
  try {
    const result = await domainService.checkDnsRecords(req.user.id, req.params.domainId);

    return success(res, {
      message: 'DNS records checked.',
      domain: result,
    });
  } catch (err) {
    next(err);
  }
};

const deleteDomain = async (req, res, next) => {
  try {
    const domain = await domainService.deleteDomain(req.user.id, req.params.domainId);

    return success(res, {
      message: 'Domain deactivated successfully.',
      domain,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addDomain,
  listDomains,
  getDomain,
  verifyDomain,
  checkDnsRecords,
  deleteDomain,
};
