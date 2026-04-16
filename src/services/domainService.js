/**
 * Domain Service
 * Business logic for domain management (add, verify, list, check DNS)
 */

const dns = require('dns');
const { promisify } = require('util');
const domainRepository = require('../repositories/domainRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const { generateDnsRecords } = require('../utils/dns');
const { encrypt } = require('../utils/encryption');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const resolveTxt = promisify(dns.resolveTxt);

/**
 * Add a new domain for the user
 */
const addDomain = async (userId, domainName) => {
  // Check domain limit from user's plan
  const userPlan = await userPlanRepository.getUserPlan(userId);
  if (!userPlan) {
    throw new AppError('No active plan found. Please contact support.', 403, 'NO_ACTIVE_PLAN');
  }

  const domainCount = await domainRepository.countByUserId(userId);
  if (domainCount >= userPlan.domain_limit) {
    throw new AppError(
      `Domain limit reached. Your ${userPlan.plan_name} plan allows ${userPlan.domain_limit} domain(s).`,
      403,
      'DOMAIN_LIMIT_REACHED',
    );
  }

  // Check if domain already exists for this user
  const existing = await domainRepository.findByUserIdAndDomain(userId, domainName);
  if (existing) {
    throw new AppError('This domain is already registered to your account.', 409, 'DOMAIN_ALREADY_EXISTS');
  }

  // Generate DNS records
  const dnsRecords = generateDnsRecords(domainName);

  // Encrypt DKIM private key before storage (if encryption key configured)
  const encryptedDkimKey = encrypt(dnsRecords.dkim.privateKey) || dnsRecords.dkim.privateKey;

  // Create domain in database
  const domain = await domainRepository.create({
    userId,
    domainName,
    verificationToken: dnsRecords.verificationToken,
    spfRecord: dnsRecords.spf.value,
    dkimRecord: dnsRecords.dkim.value,
    dkimSelector: dnsRecords.dkim.selector,
    dkimPrivateKey: encryptedDkimKey,
    dmarcRecord: dnsRecords.dmarc.value,
  });

  logger.info('Domain added', { userId, domainName, domainId: domain.id });

  return {
    domain,
    dnsRecords: {
      verification: {
        type: 'TXT',
        name: domainName,
        value: dnsRecords.verificationToken,
      },
      spf: dnsRecords.spf,
      dkim: {
        type: dnsRecords.dkim.type,
        name: dnsRecords.dkim.name,
        value: dnsRecords.dkim.value,
      },
      dmarc: dnsRecords.dmarc,
    },
  };
};

/**
 * Verify domain ownership by checking TXT records
 */
const verifyDomain = async (userId, domainId) => {
  const domain = await domainRepository.findByIdAndUserId(domainId, userId);
  if (!domain) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }

  if (domain.is_verified) {
    throw new AppError('Domain is already verified.', 400, 'DOMAIN_ALREADY_VERIFIED');
  }

  if (!domain.is_active) {
    throw new AppError('Domain has been deactivated.', 400, 'DOMAIN_DEACTIVATED');
  }

  // Look up TXT records for the domain
  let txtRecords;
  try {
    txtRecords = await resolveTxt(domain.domain_name);
  } catch (err) {
    logger.warn('DNS lookup failed', { domainId, domainName: domain.domain_name, error: err.message });
    throw new AppError(
      'Could not resolve DNS records for this domain. Please ensure the TXT record is configured correctly.',
      400,
      'DNS_LOOKUP_FAILED',
    );
  }

  // Flatten TXT records (each record can be split across multiple strings)
  const flatRecords = txtRecords.map((record) => record.join(''));

  // Check if verification token is present
  const isVerified = flatRecords.some((record) => record === domain.verification_token);

  if (!isVerified) {
    throw new AppError(
      'Verification TXT record not found. Please add the required TXT record to your DNS configuration and try again.',
      400,
      'VERIFICATION_FAILED',
    );
  }

  // Mark domain as verified
  const verifiedDomain = await domainRepository.verify(domainId);

  logger.info('Domain verified', { userId, domainId, domainName: domain.domain_name });

  return verifiedDomain;
};

/**
 * Check DNS records (SPF, DKIM, DMARC) for a domain
 */
const checkDnsRecords = async (userId, domainId) => {
  const domain = await domainRepository.findByIdAndUserId(domainId, userId);
  if (!domain) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }

  const results = {
    spf: 'not_found',
    dkim: 'not_found',
    dmarc: 'not_found',
  };

  // Check SPF record
  try {
    const txtRecords = await resolveTxt(domain.domain_name);
    const flatRecords = txtRecords.map((r) => r.join(''));
    const spfRecord = flatRecords.find((r) => r.startsWith('v=spf1'));
    if (spfRecord) {
      results.spf = spfRecord === domain.spf_record ? 'valid' : 'invalid';
    }
  } catch (err) {
    logger.debug('SPF lookup failed', { domainName: domain.domain_name, error: err.message });
  }

  // Check DKIM record
  try {
    const dkimHost = `${domain.dkim_selector}._domainkey.${domain.domain_name}`;
    const txtRecords = await resolveTxt(dkimHost);
    const flatRecords = txtRecords.map((r) => r.join(''));
    const dkimRecord = flatRecords.find((r) => r.startsWith('v=DKIM1'));
    if (dkimRecord) {
      results.dkim = dkimRecord === domain.dkim_record ? 'valid' : 'invalid';
    }
  } catch (err) {
    logger.debug('DKIM lookup failed', { domainName: domain.domain_name, error: err.message });
  }

  // Check DMARC record
  try {
    const dmarcHost = `_dmarc.${domain.domain_name}`;
    const txtRecords = await resolveTxt(dmarcHost);
    const flatRecords = txtRecords.map((r) => r.join(''));
    const dmarcRecord = flatRecords.find((r) => r.startsWith('v=DMARC1'));
    if (dmarcRecord) {
      results.dmarc = dmarcRecord === domain.dmarc_record ? 'valid' : 'invalid';
    }
  } catch (err) {
    logger.debug('DMARC lookup failed', { domainName: domain.domain_name, error: err.message });
  }

  // Update DNS status in database
  const updated = await domainRepository.updateDnsStatus(domainId, {
    spfStatus: results.spf,
    dkimStatus: results.dkim,
    dmarcStatus: results.dmarc,
  });

  logger.info('DNS records checked', { domainId, results });

  return updated;
};

/**
 * List all domains for a user
 */
const listDomains = async (userId) => {
  const domains = await domainRepository.findAllByUserId(userId);
  return domains;
};

/**
 * Get a single domain with full details
 */
const getDomain = async (userId, domainId) => {
  const domain = await domainRepository.getDomainWithVerificationToken(domainId, userId);
  if (!domain) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }
  return domain;
};

/**
 * Deactivate (soft delete) a domain
 */
const deleteDomain = async (userId, domainId) => {
  const domain = await domainRepository.findByIdAndUserId(domainId, userId);
  if (!domain) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }

  const deactivated = await domainRepository.deactivate(domainId, userId);

  logger.info('Domain deactivated', { userId, domainId, domainName: domain.domain_name });

  return deactivated;
};

module.exports = {
  addDomain,
  verifyDomain,
  checkDnsRecords,
  listDomains,
  getDomain,
  deleteDomain,
};
