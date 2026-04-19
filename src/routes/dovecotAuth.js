/**
 * Dovecot Authentication Bridge
 *
 * Dovecot sends HTTP POST requests to authenticate mailbox users for
 * IMAP / POP3 / SMTP-submission connections. This endpoint validates
 * the user's email + password against our `mailboxes` table using bcrypt.
 *
 * Dovecot config (conf.d/auth-http.conf.ext):
 *   passdb {
 *     driver = lua
 *     args = /etc/dovecot/auth-http.lua
 *   }
 *
 * Or via the checkpassword protocol (simpler):
 *   passdb {
 *     driver = checkpassword
 *     args = /usr/local/bin/dovecot-checkpw
 *   }
 *
 * This HTTP bridge supports both Dovecot's dict-proxy HTTP and a simple
 * JSON POST body: { "username": "user@domain.com", "password": "..." }
 *
 * Response:
 *   200 + JSON { authenticated: true, ... }   → allow
 *   403 + JSON { authenticated: false, ... }   → deny
 *   500                                        → temporary failure (Dovecot retries)
 *
 * Security: This endpoint MUST be restricted to localhost / internal network.
 * The DOVECOT_AUTH_SECRET header is required to prevent unauthorized access.
 */

const express = require('express');
const mailboxService = require('../services/mailboxService');
const logger = require('../utils/logger');

const router = express.Router();

const AUTH_SECRET = process.env.DOVECOT_AUTH_SECRET || '';

/**
 * Middleware: verify shared secret header.
 * Dovecot sends this in every auth request to prove it's a trusted caller.
 */
const verifyAuthSecret = (req, res, next) => {
  if (!AUTH_SECRET) {
    // No secret configured — allow only from localhost
    const ip = req.ip || req.connection?.remoteAddress;
    if (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1') {
      logger.warn('Dovecot auth rejected: no secret configured and non-local IP', { ip });
      return res.status(403).json({ authenticated: false, reason: 'FORBIDDEN' });
    }
    return next();
  }

  const provided = req.headers['x-dovecot-auth-secret'] || req.headers['x-auth-secret'] || '';
  if (provided !== AUTH_SECRET) {
    logger.warn('Dovecot auth rejected: invalid secret');
    return res.status(403).json({ authenticated: false, reason: 'INVALID_SECRET' });
  }
  return next();
};

/**
 * POST /internal/dovecot/auth
 *
 * Body: { username: "user@domain.com", password: "...", protocol: "imap"|"pop3"|"smtp" }
 *
 * Dovecot passes the protocol so we can enforce per-protocol policies if needed.
 */
router.post('/auth', verifyAuthSecret, async (req, res) => {
  const { username, password, protocol } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({
      authenticated: false,
      reason: 'MISSING_CREDENTIALS',
    });
  }

  try {
    const mbx = await mailboxService.authenticate(username, password);

    if (!mbx) {
      logger.info('Dovecot auth failed', {
        username,
        protocol: protocol || 'unknown',
        reason: 'INVALID_CREDENTIALS',
      });
      return res.status(403).json({
        authenticated: false,
        reason: 'INVALID_CREDENTIALS',
      });
    }

    logger.info('Dovecot auth success', {
      username,
      mailboxId: mbx.id,
      protocol: protocol || 'unknown',
    });

    return res.status(200).json({
      authenticated: true,
      user: username,
      mailboxId: mbx.id,
      userId: mbx.user_id,
      domainId: mbx.domain_id,
      quotaMb: mbx.quota_mb,
      // Dovecot userdb fields
      userdb: {
        uid: 'vmail',
        gid: 'vmail',
        home: `/var/mail/vhosts/${username.split('@')[1]}/${username.split('@')[0]}`,
        mail: `maildir:/var/mail/vhosts/${username.split('@')[1]}/${username.split('@')[0]}/Maildir`,
        quota_rule: `*:storage=${mbx.quota_mb}M`,
      },
    });
  } catch (err) {
    logger.error('Dovecot auth error', {
      username,
      error: err.message,
    });
    return res.status(500).json({
      authenticated: false,
      reason: 'INTERNAL_ERROR',
    });
  }
});

/**
 * GET /internal/dovecot/health
 * Quick health check for Dovecot auth bridge monitoring.
 */
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'dovecot-auth-bridge' });
});

module.exports = router;
