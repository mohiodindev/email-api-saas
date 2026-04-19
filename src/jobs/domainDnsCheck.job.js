/**
 * Domain DNS Re-check Job
 *
 * Every 24h (configurable), sweep every verified + active domain and
 * re-validate its SPF / DKIM / DMARC TXT records via live DNS queries.
 * Domains whose records no longer match are revoked (is_verified=false)
 * via the DNS monitor service, which also fires an operator alert.
 *
 * The sweep is sequential with a small per-domain delay so we don't flood
 * the upstream resolver — this job runs rarely, latency is not a concern.
 *
 * Lifecycle matches logRetention.job: start(intervalMs?) / stop().
 */

const domainRepository = require('../repositories/domainRepository');
const dnsMonitor = require('../services/dnsMonitor.service');
const logger = require('../utils/logger');

const DEFAULT_INTERVAL_MS =
  parseInt(process.env.DOMAIN_DNS_CHECK_INTERVAL_MS, 10) || 24 * 60 * 60 * 1000;
const PER_DOMAIN_DELAY_MS =
  parseInt(process.env.DOMAIN_DNS_CHECK_PER_DOMAIN_DELAY_MS, 10) || 50;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One full sweep. Runs sequentially and collects stats. Per-domain failures
 * are swallowed (logged) so one broken resolver lookup never blocks the rest
 * of the fleet.
 */
const runSweep = async () => {
  const startedAt = Date.now();
  let domains = [];

  try {
    domains = await domainRepository.findAllVerifiedActive();
  } catch (err) {
    logger.error('Domain DNS sweep: failed to load domains', { error: err.message });
    return { checked: 0, revoked: 0, failed: 0, durationMs: 0 };
  }

  logger.info('Domain DNS sweep started', {
    domainCount: domains.length,
    policy: dnsMonitor.REVOKE_POLICY,
  });

  let revoked = 0;
  let failed = 0;

  for (const d of domains) {
    try {
      const result = await dnsMonitor.reverifyDomain(d);
      if (result.revoked) {revoked += 1;}
    } catch (err) {
      failed += 1;
      logger.warn('Domain DNS sweep: per-domain check failed', {
        domainId: d.id,
        domainName: d.domain_name,
        error: err.message,
      });
    }
    if (PER_DOMAIN_DELAY_MS > 0) {await sleep(PER_DOMAIN_DELAY_MS);}
  }

  const durationMs = Date.now() - startedAt;
  logger.info('Domain DNS sweep complete', {
    checked: domains.length,
    revoked,
    failed,
    durationMs,
  });

  return { checked: domains.length, revoked, failed, durationMs };
};

let intervalHandle = null;

/**
 * Start the recurring sweep.
 * @param {number} [intervalMs] override the configured interval.
 */
const start = (intervalMs = DEFAULT_INTERVAL_MS) => {
  if (intervalHandle) {return;} // already running

  // Run once on boot (non-blocking) so a crashed+restarted process doesn't
  // wait a full 24h before the next check.
  runSweep().catch((err) =>
    logger.warn('Domain DNS sweep first pass failed', { error: err.message }),
  );

  intervalHandle = setInterval(() => {
    runSweep().catch((err) =>
      logger.warn('Domain DNS sweep interval pass failed', { error: err.message }),
    );
  }, intervalMs);
  if (typeof intervalHandle.unref === 'function') {intervalHandle.unref();}

  logger.info('Domain DNS re-check job scheduled', {
    intervalMs,
    policy: dnsMonitor.REVOKE_POLICY,
  });
};

const stop = () => {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
};

module.exports = {
  start,
  stop,
  runSweep,
};
