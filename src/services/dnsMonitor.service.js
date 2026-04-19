/**
 * DNS Monitor Service
 *
 * Stateless re-verification of a domain's SPF / DKIM / DMARC records.
 * Reuses the same TXT-record rules as domainService.checkDnsRecords but is
 * caller-agnostic (no userId scope) so the scheduled DNS-check job and the
 * tenant API can both use it.
 *
 * Policy:
 *   - DKIM is the critical record — if it's invalid OR not_found, we
 *     REVOKE verification (is_verified=false). Sending with a broken DKIM
 *     signature causes receivers to reject the message outright, so we'd
 *     rather fail loudly here than deliver unsigned mail.
 *   - SPF / DMARC failures log a warning and update status columns but do
 *     NOT revoke on their own. Most receivers tolerate one missing record
 *     and tenants often remove DMARC temporarily during migrations.
 *
 * Override via env:
 *   DOMAIN_DNS_REVOKE_POLICY=dkim     default — revoke on DKIM fail
 *   DOMAIN_DNS_REVOKE_POLICY=any      revoke on ANY record failing
 *   DOMAIN_DNS_REVOKE_POLICY=all      revoke only when ALL THREE fail
 */

const dns = require('dns');
const { promisify } = require('util');
const domainRepository = require('../repositories/domainRepository');
const monitoringAlert = require('./monitoringAlert.service');
const logger = require('../utils/logger');

const resolveTxt = promisify(dns.resolveTxt);

const REVOKE_POLICY = (process.env.DOMAIN_DNS_REVOKE_POLICY || 'dkim').toLowerCase();

const STATUS = {
  VALID: 'valid',
  INVALID: 'invalid',
  NOT_FOUND: 'not_found',
};

/**
 * Resolve a TXT hostname; return flattened string records, or [] on failure.
 * A lookup failure (NXDOMAIN, TIMEOUT, etc.) is returned as empty so the
 * caller can distinguish "not_found" from match/mismatch.
 */
const resolveTxtSafe = async (hostname) => {
  try {
    const records = await resolveTxt(hostname);
    return records.map((r) => r.join(''));
  } catch (err) {
    logger.debug('DNS lookup failed', { hostname, error: err.message });
    return [];
  }
};

/**
 * Check every record type for one domain. Returns:
 *   { spf, dkim, dmarc, checkedAt }   // statuses per record
 * Never throws — any error becomes a 'not_found' status.
 */
const checkDomainDns = async (domain) => {
  const results = {
    spf: STATUS.NOT_FOUND,
    dkim: STATUS.NOT_FOUND,
    dmarc: STATUS.NOT_FOUND,
    checkedAt: new Date().toISOString(),
  };

  // SPF
  const apex = await resolveTxtSafe(domain.domain_name);
  const spfRecord = apex.find((r) => r.startsWith('v=spf1'));
  if (spfRecord) {
    results.spf = spfRecord === domain.spf_record ? STATUS.VALID : STATUS.INVALID;
  }

  // DKIM
  if (domain.dkim_selector) {
    const dkimHost = `${domain.dkim_selector}._domainkey.${domain.domain_name}`;
    const dkim = await resolveTxtSafe(dkimHost);
    const dkimRecord = dkim.find((r) => r.startsWith('v=DKIM1'));
    if (dkimRecord) {
      results.dkim = dkimRecord === domain.dkim_record ? STATUS.VALID : STATUS.INVALID;
    }
  }

  // DMARC
  const dmarcHost = `_dmarc.${domain.domain_name}`;
  const dmarc = await resolveTxtSafe(dmarcHost);
  const dmarcRecord = dmarc.find((r) => r.startsWith('v=DMARC1'));
  if (dmarcRecord) {
    results.dmarc = dmarcRecord === domain.dmarc_record ? STATUS.VALID : STATUS.INVALID;
  }

  return results;
};

/**
 * Decide whether a result set should revoke the domain's verification.
 * Driven by DOMAIN_DNS_REVOKE_POLICY (see file header).
 */
const shouldRevoke = (results) => {
  const bad = (s) => s !== STATUS.VALID;
  switch (REVOKE_POLICY) {
    case 'any':
      return bad(results.spf) || bad(results.dkim) || bad(results.dmarc);
    case 'all':
      return bad(results.spf) && bad(results.dkim) && bad(results.dmarc);
    case 'dkim':
    default:
      return bad(results.dkim);
  }
};

/**
 * Re-check one domain and apply the outcome:
 *   - If shouldRevoke → revoke + fire operator alert.
 *   - Otherwise → just update status columns.
 *
 * Returns { revoked: boolean, results, domain }.
 */
const reverifyDomain = async (domain) => {
  const results = await checkDomainDns(domain);
  const revoke = shouldRevoke(results);

  if (revoke) {
    const updated = await domainRepository.revokeVerification(domain.id, {
      spfStatus: results.spf,
      dkimStatus: results.dkim,
      dmarcStatus: results.dmarc,
    });

    logger.warn('Domain DNS revalidation failed — verification revoked', {
      domainId: domain.id,
      domainName: domain.domain_name,
      userId: domain.user_id,
      policy: REVOKE_POLICY,
      results,
    });

    // Operator alert. Uses the same dedupe/cooldown infra as queue monitoring.
    monitoringAlert
      .fireAlert({
        key: `domain:dns:${domain.id}`,
        severity: 'warning',
        metric: 'domain_dns_revoked',
        value: 1,
        threshold: 1,
        details: {
          domainId: domain.id,
          domainName: domain.domain_name,
          userId: domain.user_id,
          policy: REVOKE_POLICY,
          ...results,
        },
      })
      .catch(() => {});

    return { revoked: true, results, domain: updated };
  }

  // No revocation — still refresh status columns so the admin UI reflects
  // the current DNS state.
  const updated = await domainRepository.updateDnsStatus(domain.id, {
    spfStatus: results.spf,
    dkimStatus: results.dkim,
    dmarcStatus: results.dmarc,
  });

  // A non-revoking partial failure still deserves a warning log so ops /
  // tenants can investigate before it escalates to a full revocation.
  const anyBad =
    results.spf !== STATUS.VALID ||
    results.dkim !== STATUS.VALID ||
    results.dmarc !== STATUS.VALID;
  if (anyBad) {
    logger.warn('Domain DNS partial failure (not revoked)', {
      domainId: domain.id,
      domainName: domain.domain_name,
      policy: REVOKE_POLICY,
      results,
    });
  }

  return { revoked: false, results, domain: updated };
};

module.exports = {
  checkDomainDns,
  reverifyDomain,
  shouldRevoke,
  STATUS,
  REVOKE_POLICY,
};
