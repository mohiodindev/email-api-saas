/**
 * Email Service
 * Business logic for the email-sending pipeline:
 *   - Plan / quota / recipient-limit enforcement
 *   - Identity resolution (API key domain identity OR mailbox identity)
 *   - email_log row creation
 *   - BullMQ enqueue
 *
 * Identity resolution:
 *   1. If `mailboxId` is provided, the `from` address MUST match that mailbox
 *      exactly, the mailbox MUST be active, and the mailbox's domain MUST be
 *      verified. On success we pass `mailboxId` and `domainId` (derived from
 *      the mailbox) into the email_log row.
 *   2. Otherwise the caller is an API key for a specific domain — the
 *      `from` address's domain-part must equal `domainName` and we link the
 *      log row to that domain_id + api_key_id.
 *
 * This is what lets tenants do "API → mailbox identity → SMTP send" as well
 * as classic domain-scoped API-key sends.
 */

const emailLogRepository = require('../repositories/emailLogRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const mailboxRepository = require('../repositories/mailboxRepository');
const domainRepository = require('../repositories/domainRepository');
const quotaService = require('./quota.service');
const mailboxQuotaService = require('./mailboxQuota.service');
const { addEmailJob } = require('../queues/emailQueue');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { isPlanExpired } = require('../middleware/planCheck.middleware');

/**
 * Resolve which domain/mailbox a send is authorised under.
 * Returns { domainId, domainName, mailboxId|null, apiKeyId|null }.
 */
const resolveIdentity = async ({ userId, from, domainName, apiKeyId, mailboxId, domainId }) => {
  if (mailboxId) {
    const mbx = await mailboxRepository.findById(mailboxId);
    if (!mbx || mbx.user_id !== userId) {
      throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
    }
    if (!mbx.is_active) {
      throw new AppError('Mailbox is deactivated.', 403, 'MAILBOX_INACTIVE');
    }
    if (from.toLowerCase() !== mbx.email.toLowerCase()) {
      throw new AppError(
        `"from" must equal the mailbox email (${mbx.email}) when sending from a mailbox identity.`,
        400,
        'MAILBOX_FROM_MISMATCH',
      );
    }
    const domain = await domainRepository.findById(mbx.domain_id);
    if (!domain || !domain.is_verified) {
      throw new AppError(
        'Mailbox domain is not verified. Verify the domain before sending.',
        400,
        'DOMAIN_NOT_VERIFIED',
      );
    }
    return {
      domainId: domain.id,
      domainName: domain.domain_name,
      mailboxId: mbx.id,
      mailbox: mbx,
      apiKeyId: apiKeyId || null,
    };
  }

  // API-key-scoped send
  const fromDomain = from.split('@')[1];
  if (!fromDomain || fromDomain.toLowerCase() !== (domainName || '').toLowerCase()) {
    throw new AppError(
      `The "from" address must use the domain "${domainName}" associated with this API key.`,
      400,
      'DOMAIN_MISMATCH',
    );
  }

  // Suspend sends when the daily DNS check revoked verification. This is the
  // same gate that blocks mailbox-identity sends (above) — without it the
  // API-key path would keep delivering even after dnsMonitor marked the
  // domain unverified.
  const domainRow = await domainRepository.findById(domainId);
  if (!domainRow) {
    throw new AppError('Domain not found.', 404, 'DOMAIN_NOT_FOUND');
  }
  if (!domainRow.is_active) {
    throw new AppError('Domain is deactivated.', 403, 'DOMAIN_INACTIVE');
  }
  if (!domainRow.is_verified) {
    throw new AppError(
      'Domain verification has been revoked (DNS records invalid). Re-verify the domain before sending.',
      403,
      'DOMAIN_VERIFICATION_REVOKED',
    );
  }

  return {
    domainId,
    domainName,
    mailboxId: null,
    mailbox: null,
    apiKeyId,
  };
};

/**
 * Queue an email for sending via BullMQ.
 */
const sendEmail = async ({
  userId,
  domainId,
  domainName,
  apiKeyId,
  mailboxId,
  from,
  to,
  subject,
  text,
  html,
  attachments,
}) => {
  // Plan / expiration gate
  const userPlan = await userPlanRepository.getUserPlan(userId);
  if (!userPlan) {
    throw new AppError('No active plan found. Please contact support.', 403, 'NO_ACTIVE_PLAN');
  }
  if (isPlanExpired(userPlan.plan_expires_at)) {
    logger.warn('Email send blocked: Plan expired', {
      userId,
      planId: userPlan.plan_id,
      expiredAt: userPlan.plan_expires_at,
    });
    throw new AppError(
      'Your subscription has expired. Please renew to send emails.',
      403,
      'PLAN_EXPIRED',
    );
  }

  // Resolve identity (API key or mailbox)
  const identity = await resolveIdentity({
    userId,
    from,
    domainName,
    apiKeyId,
    mailboxId,
    domainId,
  });

  // Recipient limit
  const recipients = Array.isArray(to) ? to : [to];
  if (recipients.length > userPlan.max_recipients_per_email) {
    throw new AppError(
      `Too many recipients. Your ${userPlan.plan_name} plan allows ${userPlan.max_recipients_per_email} recipient(s) per email.`,
      400,
      'RECIPIENT_LIMIT_EXCEEDED',
    );
  }

  // ─── Per-user quota (plan level) ─────────────────────────────
  const quota = await quotaService.checkAndIncrement(
    userId,
    userPlan.daily_email_limit,
    userPlan.monthly_email_limit,
  );
  if (!quota.allowed) {
    if (quota.reason === 'DAILY_LIMIT_REACHED') {
      throw new AppError(
        `Daily email limit reached. Your ${userPlan.plan_name} plan allows ${userPlan.daily_email_limit} emails per day.`,
        429,
        'DAILY_LIMIT_REACHED',
      );
    }
    if (quota.reason === 'MONTHLY_LIMIT_REACHED') {
      throw new AppError(
        `Monthly email limit reached. Your ${userPlan.plan_name} plan allows ${userPlan.monthly_email_limit} emails per month.`,
        429,
        'MONTHLY_LIMIT_REACHED',
      );
    }
    throw new AppError('Quota exceeded.', 429, 'QUOTA_EXCEEDED');
  }

  // ─── Per-mailbox quota (mailbox-identity sends only) ─────────
  // Applies in addition to the plan quota — useful to cap a single mailbox
  // inside a bigger account. Skipped for API-key → domain sends.
  if (identity.mailbox) {
    const mbxQuota = await mailboxQuotaService.checkAndIncrement(identity.mailbox);
    if (!mbxQuota.allowed) {
      // Roll back the per-user counters we just took — the user isn't at
      // fault for the mailbox cap.
      await quotaService.decrementCounters(userId);

      if (mbxQuota.reason === 'MAILBOX_DAILY_LIMIT_REACHED') {
        throw new AppError(
          `Mailbox daily send limit reached (${mbxQuota.limits.daily}/day).`,
          429,
          'MAILBOX_DAILY_LIMIT_REACHED',
          { mailbox_id: identity.mailboxId, limit: mbxQuota.limits.daily },
        );
      }
      if (mbxQuota.reason === 'MAILBOX_MONTHLY_LIMIT_REACHED') {
        throw new AppError(
          `Mailbox monthly send limit reached (${mbxQuota.limits.monthly}/month).`,
          429,
          'MAILBOX_MONTHLY_LIMIT_REACHED',
          { mailbox_id: identity.mailboxId, limit: mbxQuota.limits.monthly },
        );
      }
      throw new AppError('Mailbox quota exceeded.', 429, 'MAILBOX_QUOTA_EXCEEDED');
    }
  }

  // Create email_log row (status = queued)
  let emailLog;
  try {
    emailLog = await emailLogRepository.create({
      userId,
      domainId: identity.domainId,
      apiKeyId: identity.apiKeyId,
      mailboxId: identity.mailboxId,
      fromEmail: from,
      toEmail: recipients.join(', '),
      subject,
    });
  } catch (err) {
    // Roll back BOTH counter sets — log insert failed, no email was queued.
    await quotaService.decrementCounters(userId);
    if (identity.mailboxId) {
      await mailboxQuotaService.decrementCounters(identity.mailboxId);
    }
    throw err;
  }

  // Mirror the outgoing message into the sender mailbox's "Sent" folder.
  // Starts in status='queued'; the email worker flips it to 'sent' or
  // 'failed' once the SMTP outcome is known (see workers/email.worker.js,
  // syncMailboxSentRow). Non-fatal — a Sent-folder insert failure must
  // never block the actual send.
  if (identity.mailboxId) {
    try {
      const sizeBytes = Buffer.byteLength(
        `${subject || ''}${text || ''}${html || ''}`,
        'utf8',
      );
      await mailboxRepository.createMessage({
        mailboxId: identity.mailboxId,
        emailLogId: emailLog.id,
        folder: 'sent',
        status: 'queued',
        subject,
        bodyText: text || null,
        bodyHtml: html || null,
        fromEmail: from,
        toEmail: recipients.join(', '),
        sizeBytes,
        receivedAt: new Date(),
      });
    } catch (sentErr) {
      logger.warn('Sent-folder insert failed (non-fatal)', {
        emailLogId: emailLog.id,
        mailboxId: identity.mailboxId,
        error: sentErr.message,
      });
    }
  }

  logger.info('Email queued', {
    emailLogId: emailLog.id,
    identity: identity.mailboxId ? 'mailbox' : 'api_key',
    mailboxId: identity.mailboxId,
    from,
    to: recipients,
    subject,
  });

  // Push job into queue. The worker re-reads domainId/mailboxId from the log
  // via email_logs but we include in data for fast path.
  // Attachments are passed as metadata only (filename + contentType + base64
  // content). The worker converts them to Nodemailer attachment objects.
  const job = await addEmailJob({
    emailLogId: emailLog.id,
    userId,
    ratePerSecond: userPlan.rate_limit_per_second,
    domainId: identity.domainId,
    mailboxId: identity.mailboxId,
    from,
    to: recipients,
    subject,
    text: text || null,
    html: html || null,
    attachments: attachments || null,
  });

  return { emailLog, jobId: job.id };
};

const getEmailLog = async (userId, logId) => {
  const log = await emailLogRepository.findByIdAndUserId(logId, userId);
  if (!log) {
    throw new AppError('Email log not found.', 404, 'EMAIL_LOG_NOT_FOUND');
  }
  return log;
};

const listEmailLogs = async (userId, { limit, offset, status, domainId } = {}) =>
  emailLogRepository.findAllByUserId(userId, { limit, offset, status, domainId });

module.exports = {
  sendEmail,
  getEmailLog,
  listEmailLogs,
  resolveIdentity,
};
