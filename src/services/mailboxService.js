/**
 * Mailbox Service
 *
 * Rules:
 *   - A mailbox can only be created for a domain the user owns AND that
 *     has `is_verified = true`.
 *   - Email must be `<local>@<verified_domain_name>`.
 *   - Password is stored as a bcrypt hash (cost from BCRYPT_COST env, default 12).
 *   - Returned records never expose password_hash.
 */

const bcrypt = require('bcryptjs');
const mailboxRepository = require('../repositories/mailboxRepository');
const domainRepository = require('../repositories/domainRepository');
const mailboxQuotaService = require('./mailboxQuota.service');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const BCRYPT_COST = parseInt(process.env.BCRYPT_COST, 10) || 12;
const LOCAL_PART_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/;
const MIN_PASSWORD_LEN = 10;

const sanitize = (mbx) => {
  if (!mbx) {return null;}
  const { password_hash: _unusedHash, ...rest } = mbx; // eslint-disable-line no-unused-vars
  return rest;
};

const assertVerifiedDomain = (domain) => {
  if (!domain) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }
  if (!domain.is_verified) {
    throw new AppError(
      'Mailboxes can only be created on verified domains. Verify your domain first.',
      400,
      'DOMAIN_NOT_VERIFIED',
    );
  }
  if (!domain.is_active) {
    throw new AppError('Domain is deactivated.', 400, 'DOMAIN_INACTIVE');
  }
};

const createMailbox = async ({
  userId,
  domainId,
  localPart,
  password,
  displayName,
  quotaMb,
  dailySendLimit,
  monthlySendLimit,
}) => {
  // Validate password early (cheap) before hitting DB
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LEN) {
    throw new AppError(
      `Password must be at least ${MIN_PASSWORD_LEN} characters.`,
      400,
      'MAILBOX_PASSWORD_TOO_SHORT',
    );
  }
  if (!LOCAL_PART_REGEX.test(localPart)) {
    throw new AppError(
      'Mailbox local part must be a valid email local part (1–64 chars).',
      400,
      'MAILBOX_LOCAL_PART_INVALID',
    );
  }

  const domain = await domainRepository.findByIdAndUserId(domainId, userId);
  assertVerifiedDomain(domain);

  const email = `${localPart.toLowerCase()}@${domain.domain_name.toLowerCase()}`;

  const existing = await mailboxRepository.findByEmail(email);
  if (existing) {
    throw new AppError('A mailbox with this email already exists.', 409, 'MAILBOX_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  try {
    const mbx = await mailboxRepository.create({
      domainId: domain.id,
      userId,
      email,
      passwordHash,
      displayName: displayName || null,
      quotaMb: quotaMb || 1024,
      dailySendLimit,
      monthlySendLimit,
    });

    logger.info('Mailbox created', { mailboxId: mbx.id, email, userId });
    return sanitize(mbx);
  } catch (err) {
    // Trigger errors have ERRCODE 23514 — translate to a 400
    if (err.code === '23514') {
      throw new AppError(err.message, 400, 'MAILBOX_CONSTRAINT_VIOLATION');
    }
    if (err.code === '23505') {
      throw new AppError('A mailbox with this email already exists.', 409, 'MAILBOX_EXISTS');
    }
    throw err;
  }
};

const listMailboxes = (userId) =>
  mailboxRepository.listByUser(userId).then((rows) => rows.map(sanitize));

const listByDomain = async (userId, domainId) => {
  const domain = await domainRepository.findByIdAndUserId(domainId, userId);
  if (!domain) {throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');}
  return mailboxRepository.listByDomain(domainId, userId).then((rows) => rows.map(sanitize));
};

const getMailbox = async (userId, id) => {
  const mbx = await mailboxRepository.findById(id);
  if (!mbx || mbx.user_id !== userId) {
    throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
  }
  return sanitize(mbx);
};

const updatePassword = async (userId, id, newPassword) => {
  if (!newPassword || newPassword.length < MIN_PASSWORD_LEN) {
    throw new AppError(
      `Password must be at least ${MIN_PASSWORD_LEN} characters.`,
      400,
      'MAILBOX_PASSWORD_TOO_SHORT',
    );
  }
  const mbx = await mailboxRepository.findById(id);
  if (!mbx || mbx.user_id !== userId) {
    throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  const updated = await mailboxRepository.updatePasswordHash(id, passwordHash);
  logger.info('Mailbox password rotated', { mailboxId: id, userId });
  return sanitize(updated);
};

/**
 * Patch the daily / monthly send limits on a mailbox. Pass 0 to mean
 * "unlimited" for that dimension.
 */
const updateLimits = async (userId, id, { dailySendLimit, monthlySendLimit }) => {
  const mbx = await mailboxRepository.findById(id);
  if (!mbx || mbx.user_id !== userId) {
    throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
  }
  const updated = await mailboxRepository.updateLimits(id, userId, {
    dailySendLimit,
    monthlySendLimit,
  });
  logger.info('Mailbox send limits updated', {
    mailboxId: id,
    userId,
    dailySendLimit: updated.daily_send_limit,
    monthlySendLimit: updated.monthly_send_limit,
  });
  return sanitize(updated);
};

/**
 * Return current-period usage + effective caps for a mailbox.
 */
const getUsage = async (userId, id) => {
  const mbx = await mailboxRepository.findById(id);
  if (!mbx || mbx.user_id !== userId) {
    throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
  }
  const usage = await mailboxQuotaService.getUsage(mbx);
  return {
    mailboxId: mbx.id,
    email: mbx.email,
    daily: {
      used: usage.daily,
      limit: usage.limits.daily,
      remaining: usage.limits.daily > 0
        ? Math.max(0, usage.limits.daily - usage.daily)
        : null, // null = unlimited
    },
    monthly: {
      used: usage.monthly,
      limit: usage.limits.monthly,
      remaining: usage.limits.monthly > 0
        ? Math.max(0, usage.limits.monthly - usage.monthly)
        : null,
    },
  };
};

const setActive = async (userId, id, isActive) => {
  const updated = await mailboxRepository.setActive(id, userId, isActive);
  if (!updated) {throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');}
  return sanitize(updated);
};

const deleteMailbox = async (userId, id) => {
  const removed = await mailboxRepository.remove(id, userId);
  if (!removed) {throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');}
  return true;
};

/**
 * Authenticate a mailbox by email + password.
 * Used by IMAP/LMTP auth hooks and the webmail UI.
 */
const authenticate = async (email, password) => {
  const mbx = await mailboxRepository.findByEmailWithDomain(email.toLowerCase());
  if (!mbx || !mbx.is_active || !mbx.is_verified) {
    return null;
  }
  const ok = await bcrypt.compare(password, mbx.password_hash);
  if (!ok) {return null;}

  mailboxRepository.updateLastLogin(mbx.id).catch(() => {});
  return sanitize(mbx);
};

module.exports = {
  createMailbox,
  listMailboxes,
  listByDomain,
  getMailbox,
  updatePassword,
  updateLimits,
  getUsage,
  setActive,
  deleteMailbox,
  authenticate,
};
