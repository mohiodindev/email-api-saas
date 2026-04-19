/**
 * Per-Mailbox Rate Limiter Middleware
 *
 * HTTP-side enforcement of the per-mailbox per-minute send cap that mirrors
 * the worker-side check in email.worker.js. Returns a proper 429 to the
 * caller so they don't wait for the queued job to fail.
 *
 * Redis key: rate:mailbox:{mailboxId}  (shared with the worker).
 *
 * Must be placed AFTER `authenticate` and AFTER the route has extracted
 * `req.params.id` (mailbox id).
 */

const rateLimiter = require('../services/rateLimiter.service');
const { AppError } = require('./errorHandler');

const MAILBOX_RATE_PER_MINUTE =
  parseInt(process.env.MAILBOX_RATE_PER_MINUTE, 10) || 60;

const enforceMailboxRate = async (req, res, next) => {
  try {
    const mailboxId = req.params.id;
    if (!mailboxId || MAILBOX_RATE_PER_MINUTE <= 0) {
      return next();
    }

    const result = await rateLimiter.acquireMailboxToken(
      mailboxId,
      MAILBOX_RATE_PER_MINUTE,
    );

    if (result.allowed) {
      return next();
    }

    const retryAfterSec = Math.max(1, Math.ceil((result.retryAfterMs || 1000) / 1000));
    res.set('Retry-After', String(retryAfterSec));

    throw new AppError(
      'Mailbox rate exceeded',
      429,
      'MAILBOX_RATE_EXCEEDED',
      {
        mailbox_id: mailboxId,
        limit_per_minute: MAILBOX_RATE_PER_MINUTE,
        retry_after: retryAfterSec,
      },
    );
  } catch (err) {
    return next(err);
  }
};

module.exports = { enforceMailboxRate };
