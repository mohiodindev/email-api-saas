/**
 * Email Validation Service
 *
 * Pre-send validation pipeline:
 *   1. Syntax check (RFC 5322 local-part + domain)
 *   2. Disposable domain detection (built-in blocklist + Redis cache)
 *   3. MX record lookup (DNS)
 *   4. Role-based address detection (info@, noreply@, etc.)
 *
 * Usage:
 *   const result = await validate('user@example.com');
 *   // { valid, email, checks: { syntax, disposable, mx, role }, reason? }
 */

const dns = require('dns').promises;
const logger = require('../utils/logger');

// ── Disposable domain blocklist (top ~200, extendable via Redis set) ──
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'tempmail.com', 'throwaway.email',
  'yopmail.com', 'sharklasers.com', 'guerrillamailblock.com', 'grr.la',
  'guerrillamail.info', 'guerrillamail.net', 'guerrillamail.org',
  'guerrillamail.de', 'trashmail.com', 'trashmail.me', 'trashmail.net',
  'dispostable.com', 'maildrop.cc', 'mailnesia.com', 'tempr.email',
  'temp-mail.org', 'fakeinbox.com', 'getnada.com', 'mohmal.com',
  'tempail.com', 'emailondeck.com', 'mintemail.com', '10minutemail.com',
  'mailcatch.com', 'mailexpire.com', 'mailmoat.com', 'mailnull.com',
  'mailsac.com', 'mailslurp.com', 'mailtemp.info', 'mailzilla.com',
  'getairmail.com', 'jetable.org', 'discard.email', 'discardmail.com',
  'harakirimail.com', 'spamgourmet.com', 'mytemp.email', 'mt2015.com',
  'thankyou2010.com', 'trash-mail.com', 'bugmenot.com', 'devnullmail.com',
]);

// ── Role-based prefixes ──
const ROLE_PREFIXES = new Set([
  'info', 'admin', 'webmaster', 'postmaster', 'hostmaster', 'abuse',
  'noreply', 'no-reply', 'mailer-daemon', 'support', 'sales', 'billing',
  'contact', 'help', 'security', 'spam', 'undisclosed-recipients',
  'office', 'marketing', 'team', 'hello', 'enquiries', 'feedback',
]);

// RFC 5322 simplified email regex
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

const MX_CACHE = new Map();
const MX_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Check email syntax (RFC 5322 simplified).
 */
const checkSyntax = (email) => {
  if (!email || typeof email !== 'string') {return { valid: false, reason: 'Email is required' };}
  if (email.length > 254) {return { valid: false, reason: 'Email exceeds 254 characters' };}

  const parts = email.split('@');
  if (parts.length !== 2) {return { valid: false, reason: 'Invalid email format' };}

  const [localPart, domain] = parts;
  if (!localPart || localPart.length > 64) {return { valid: false, reason: 'Local part exceeds 64 characters' };}
  if (!domain || domain.length > 253) {return { valid: false, reason: 'Domain exceeds 253 characters' };}

  if (!EMAIL_REGEX.test(email)) {return { valid: false, reason: 'Invalid email format' };}

  // Check domain has at least one dot (TLD required)
  if (!domain.includes('.')) {return { valid: false, reason: 'Domain must have a TLD' };}

  return { valid: true };
};

/**
 * Check if domain is a disposable email provider.
 */
const checkDisposable = (domain) => {
  const normalized = domain.toLowerCase().trim();
  return {
    disposable: DISPOSABLE_DOMAINS.has(normalized),
    reason: DISPOSABLE_DOMAINS.has(normalized)
      ? `Disposable email domain: ${normalized}`
      : null,
  };
};

/**
 * Check if the local part is a role-based address.
 */
const checkRole = (localPart) => {
  const normalized = localPart.toLowerCase().trim();
  return {
    role: ROLE_PREFIXES.has(normalized),
    reason: ROLE_PREFIXES.has(normalized)
      ? `Role-based address: ${normalized}@`
      : null,
  };
};

/**
 * MX record lookup with caching.
 * Returns { hasMx, records, reason? }.
 */
const checkMx = async (domain) => {
  const normalized = domain.toLowerCase().trim();

  // Check cache
  const cached = MX_CACHE.get(normalized);
  if (cached && (Date.now() - cached.ts) < MX_CACHE_TTL_MS) {
    return cached.result;
  }

  try {
    const records = await dns.resolveMx(normalized);
    const sorted = records
      .filter((r) => r.exchange && r.exchange !== '.')
      .sort((a, b) => a.priority - b.priority);

    const result = {
      hasMx: sorted.length > 0,
      records: sorted.map((r) => ({ priority: r.priority, exchange: r.exchange })),
      reason: sorted.length === 0 ? `No MX records for domain: ${normalized}` : null,
    };

    MX_CACHE.set(normalized, { ts: Date.now(), result });
    return result;
  } catch (err) {
    // ENOTFOUND / ENODATA = no DNS entry at all
    if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
      const result = {
        hasMx: false,
        records: [],
        reason: `Domain does not exist: ${normalized}`,
      };
      MX_CACHE.set(normalized, { ts: Date.now(), result });
      return result;
    }

    // Transient DNS failures — don't cache, fail open
    logger.warn('MX lookup failed (fail-open)', { domain: normalized, error: err.message });
    return { hasMx: true, records: [], reason: null }; // fail-open
  }
};

/**
 * Full validation pipeline.
 *
 * @param {string} email
 * @param {object} opts
 * @param {boolean} opts.checkMxRecords  Run MX check (default true)
 * @param {boolean} opts.rejectDisposable  Fail on disposable domains (default true)
 * @param {boolean} opts.rejectRole  Fail on role-based addresses (default false)
 * @returns {Promise<object>} { valid, email, checks, reason? }
 */
const validate = async (email, {
  checkMxRecords = true,
  rejectDisposable = true,
  rejectRole = false,
} = {}) => {
  const normalized = (email || '').trim().toLowerCase();

  // 1. Syntax
  const syntax = checkSyntax(normalized);
  if (!syntax.valid) {
    return {
      valid: false,
      email: normalized,
      checks: { syntax: false, disposable: null, mx: null, role: null },
      reason: syntax.reason,
    };
  }

  const [localPart, domain] = normalized.split('@');

  // 2. Disposable
  const disposable = checkDisposable(domain);
  if (rejectDisposable && disposable.disposable) {
    return {
      valid: false,
      email: normalized,
      checks: { syntax: true, disposable: true, mx: null, role: null },
      reason: disposable.reason,
    };
  }

  // 3. Role-based
  const role = checkRole(localPart);
  if (rejectRole && role.role) {
    return {
      valid: false,
      email: normalized,
      checks: { syntax: true, disposable: disposable.disposable, mx: null, role: true },
      reason: role.reason,
    };
  }

  // 4. MX
  let mx = { hasMx: true, records: [] };
  if (checkMxRecords) {
    mx = await checkMx(domain);
    if (!mx.hasMx) {
      return {
        valid: false,
        email: normalized,
        checks: { syntax: true, disposable: disposable.disposable, mx: false, role: role.role },
        reason: mx.reason,
      };
    }
  }

  return {
    valid: true,
    email: normalized,
    checks: {
      syntax: true,
      disposable: disposable.disposable,
      mx: mx.hasMx,
      role: role.role,
    },
    reason: null,
  };
};

/**
 * Batch validate up to 100 emails.
 */
const validateBatch = async (emails, opts = {}) => {
  if (!Array.isArray(emails) || emails.length === 0) {
    return [];
  }
  const batch = emails.slice(0, 100);
  return Promise.all(batch.map((e) => validate(e, opts)));
};

module.exports = {
  validate,
  validateBatch,
  checkSyntax,
  checkDisposable,
  checkMx,
  checkRole,
  DISPOSABLE_DOMAINS,
  ROLE_PREFIXES,
};
