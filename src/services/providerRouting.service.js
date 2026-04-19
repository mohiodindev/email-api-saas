/**
 * Provider Routing Service
 *
 * Responsible for picking an upstream SMTP provider for a given domain.
 *
 * Strategy:
 *   1. Group candidate providers by domain_priority ASC (lower = preferred tier).
 *   2. Within the top tier, pick using weighted-random selection (weight field).
 *   3. If all providers in a tier fail, fall back to the next-priority tier.
 *   4. Providers marked failed in-flight (via `exclude`) are skipped so the worker
 *      can retry through every remaining provider without re-picking a dead one.
 *
 * Caching:
 *   - Active provider list per domain is cached in Redis with a short TTL
 *     (ROUTE_CACHE_TTL_SECONDS). On cache miss we fall back to Postgres.
 *   - invalidate(domainId) lets the admin UI force a refresh on config change.
 */

const crypto = require('crypto');
const providerRepository = require('../repositories/providerRepository');
const circuitBreaker = require('./providerCircuitBreaker.service');
const { getSharedRedis } = require('../config/redisClient');
const { decrypt } = require('../utils/encryption');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const CACHE_PREFIX = 'cache:providers:domain:';
const ROUTE_CACHE_TTL_SECONDS = parseInt(
  process.env.PROVIDER_ROUTE_CACHE_TTL,
  10,
) || 30;

const cacheKey = (domainId) => `${CACHE_PREFIX}${domainId || 'global'}`;

/**
 * Load candidate providers from Redis or Postgres.
 * The cached payload deliberately *includes* the encrypted smtp_pass as stored
 * in the DB — decryption happens on use so Redis only ever holds ciphertext.
 */
const loadCandidates = async (domainId) => {
  const client = getSharedRedis();
  const key = cacheKey(domainId);

  try {
    const cached = await client.get(key);
    if (cached) {
      return JSON.parse(cached);
    }
  } catch (err) {
    logger.debug('Provider cache read failed (non-fatal)', { error: err.message });
  }

  const rows = await providerRepository.findActiveForDomain(domainId);

  try {
    await client.set(key, JSON.stringify(rows), 'EX', ROUTE_CACHE_TTL_SECONDS);
  } catch (err) {
    logger.debug('Provider cache write failed (non-fatal)', { error: err.message });
  }

  return rows;
};

/**
 * Cryptographically-strong weighted random pick.
 * `items` must be [{ weight, ... }, ...] with weight >= 0.
 */
const weightedPick = (items) => {
  if (items.length === 0) {return null;}
  if (items.length === 1) {return items[0];}

  const totalWeight = items.reduce((sum, it) => sum + Math.max(0, it.weight || 0), 0);
  if (totalWeight <= 0) {
    return items[0];
  }

  // Use crypto.randomInt for an unbiased pick in [0, totalWeight)
  const roll = crypto.randomInt(0, totalWeight);
  let cursor = 0;
  for (const item of items) {
    cursor += Math.max(0, item.weight || 0);
    if (roll < cursor) {
      return item;
    }
  }
  return items[items.length - 1];
};

/**
 * Build a Nodemailer-compatible SMTP config from a DB provider row.
 * Decrypts the stored smtp_pass lazily (never cached in cleartext).
 */
const toSmtpConfig = (provider) => {
  if (!provider) {return null;}

  const encryption = provider.encryption || 'tls';
  const secure = encryption === 'ssl';
  const requireTLS = encryption === 'starttls' || encryption === 'tls';

  const auth =
    provider.smtp_user && provider.smtp_pass
      ? { user: provider.smtp_user, pass: decrypt(provider.smtp_pass) }
      : undefined;

  return {
    providerId: provider.id,
    providerName: provider.name,
    providerType: provider.type,
    maxConnections: provider.max_connections,
    transport: {
      host: provider.smtp_host,
      port: provider.smtp_port,
      secure,
      requireTLS,
      auth,
    },
  };
};

/**
 * Pick the next provider for a domain, skipping any already-attempted ones.
 *
 * @param {string} domainId
 * @param {object} [opts]
 * @param {string[]} [opts.exclude]  provider ids already attempted in this send
 * @returns {Promise<object|null>}   SMTP config object (see toSmtpConfig) or null
 */
const getProviderForDomain = async (domainId, { exclude = [] } = {}) => {
  if (!domainId) {
    throw new AppError('domainId is required for provider routing.', 400, 'ROUTING_DOMAIN_REQUIRED');
  }

  const candidates = await loadCandidates(domainId);
  // Skip providers whose circuit breaker is currently OPEN.
  const openSet = await circuitBreaker.getOpenSet(candidates.map((p) => p.id));
  const remaining = candidates.filter(
    (p) => !exclude.includes(p.id) && !openSet.has(p.id),
  );

  if (remaining.length === 0) {
    return null;
  }

  // Group by domain_priority — lower priority is preferred tier.
  const topPriority = remaining.reduce(
    (min, p) => (p.domain_priority < min ? p.domain_priority : min),
    remaining[0].domain_priority,
  );
  const tier = remaining.filter((p) => p.domain_priority === topPriority);

  const picked = weightedPick(tier);
  return toSmtpConfig(picked);
};

/**
 * Return *all* candidate providers for a domain, in the order they should be
 * tried. The email worker uses this to implement its failover loop without
 * repeatedly hitting Redis.
 */
const listProvidersForDomain = async (domainId) => {
  const candidates = await loadCandidates(domainId);

  // Drop providers whose circuit breaker is currently OPEN — they're in
  // cooldown. The breaker key auto-expires after COOLDOWN_SECONDS, so this
  // filter re-admits them on the next call without any background process.
  const openSet = await circuitBreaker.getOpenSet(candidates.map((p) => p.id));
  const healthy = candidates.filter((p) => !openSet.has(p.id));

  if (healthy.length === 0 && candidates.length > 0) {
    logger.warn('All providers for domain are in circuit-OPEN state — falling back to empty chain', {
      domainId,
      tripped: [...openSet],
    });
  }

  // Sort: primary tier first (ASC priority), then weighted-random within tier.
  const byPriority = new Map();
  for (const p of healthy) {
    if (!byPriority.has(p.domain_priority)) {byPriority.set(p.domain_priority, []);}
    byPriority.get(p.domain_priority).push(p);
  }

  const priorities = [...byPriority.keys()].sort((a, b) => a - b);
  const ordered = [];
  for (const prio of priorities) {
    const bucket = byPriority.get(prio);
    // Shuffle the bucket using weights to diversify within a tier.
    const remaining = [...bucket];
    while (remaining.length > 0) {
      const pick = weightedPick(remaining);
      ordered.push(pick);
      const idx = remaining.indexOf(pick);
      remaining.splice(idx, 1);
    }
  }

  return ordered.map(toSmtpConfig).filter(Boolean);
};

const invalidate = async (domainId) => {
  try {
    const client = getSharedRedis();
    if (domainId) {
      await client.del(cacheKey(domainId));
    } else {
      const keys = await client.keys(`${CACHE_PREFIX}*`);
      if (keys.length) {
        await client.del(keys);
      }
    }
  } catch (err) {
    logger.debug('Provider cache invalidate failed (non-fatal)', { error: err.message });
  }
};

module.exports = {
  getProviderForDomain,
  listProvidersForDomain,
  invalidate,
  // Exposed for tests / reuse
  weightedPick,
  toSmtpConfig,
};
