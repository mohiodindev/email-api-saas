/**
 * DKIM Service
 * Loads DKIM signing configuration per domain for Nodemailer.
 * Caches DKIM keys in memory to avoid repeated DB lookups per email.
 */

const domainRepository = require('../repositories/domainRepository');
const { decrypt } = require('../utils/encryption');
const logger = require('../utils/logger');

// In-memory cache: domainId -> { domainName, keySelector, privateKey, cachedAt }
const dkimCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Get DKIM signing options for Nodemailer.
 *
 * @param {string} domainId - The domain UUID
 * @returns {Promise<{domainName: string, keySelector: string, privateKey: string}|null>}
 *   Returns null if DKIM is not available for this domain.
 */
const getDkimOptions = async (domainId) => {
  // Check cache
  const cached = dkimCache.get(domainId);
  if (cached && (Date.now() - cached.cachedAt) < CACHE_TTL_MS) {
    return {
      domainName: cached.domainName,
      keySelector: cached.keySelector,
      privateKey: cached.privateKey,
    };
  }

  try {
    const domain = await domainRepository.findById(domainId);

    if (!domain) {
      logger.warn('DKIM: domain not found', { domainId });
      return null;
    }

    if (!domain.dkim_private_key || !domain.dkim_selector) {
      logger.warn('DKIM: missing private key or selector', {
        domainId,
        domainName: domain.domain_name,
        hasPrivateKey: !!domain.dkim_private_key,
        hasSelector: !!domain.dkim_selector,
      });
      return null;
    }

    // Decrypt the private key (handles both encrypted and plaintext for backward compat)
    const privateKey = decrypt(domain.dkim_private_key);

    const entry = {
      domainName: domain.domain_name,
      keySelector: domain.dkim_selector,
      privateKey,
      cachedAt: Date.now(),
    };

    dkimCache.set(domainId, entry);

    return {
      domainName: entry.domainName,
      keySelector: entry.keySelector,
      privateKey: entry.privateKey,
    };
  } catch (err) {
    logger.error('DKIM: failed to load signing config', {
      domainId,
      error: err.message,
    });
    return null;
  }
};

/**
 * Build the Nodemailer `dkim` option object for a given domain.
 *
 * @param {string} domainId
 * @returns {Promise<object|undefined>} Nodemailer dkim config or undefined if unavailable
 */
const buildNodemailerDkim = async (domainId) => {
  const opts = await getDkimOptions(domainId);
  if (!opts) {
    return undefined;
  }

  return {
    domainName: opts.domainName,
    keySelector: opts.keySelector,
    privateKey: opts.privateKey,
  };
};

/**
 * Clear the DKIM cache (for testing or domain key rotation).
 */
const clearCache = () => {
  dkimCache.clear();
};

module.exports = {
  getDkimOptions,
  buildNodemailerDkim,
  clearCache,
};
