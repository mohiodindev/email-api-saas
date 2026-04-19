/**
 * Email Worker
 * BullMQ worker that processes email jobs from the queue.
 *
 * Responsibilities:
 *   - Enforce plan / quota / suppression gates (fail-closed).
 *   - Per-user rate limiting (token bucket).
 *   - DKIM signing via domain repository.
 *   - Open / click tracking injection (inline pixel + link rewriting).
 *   - Dynamic provider selection with multi-provider failover.
 *   - Emit webhook events (email.sent / email.failed / email.bounced).
 *   - Retry control via smtpErrorClassifier.
 */

const { Worker } = require('bullmq');
const nodemailer = require('nodemailer');
const { redisConnection } = require('../config/redis');
const config = require('../config');
const emailLogRepository = require('../repositories/emailLogRepository');
const suppressionRepository = require('../repositories/suppressionRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const providerRepository = require('../repositories/providerRepository');
const mailboxRepository = require('../repositories/mailboxRepository');
const rateLimiter = require('../services/rateLimiter.service');
const dkimService = require('../services/dkim.service');
const providerRouting = require('../services/providerRouting.service');
const circuitBreaker = require('../services/providerCircuitBreaker.service');
const webhookDispatcher = require('../services/webhookDispatcher.service');
const trackingService = require('../services/tracking.service');
const { classifySmtpError, getRetryStrategy } = require('../utils/smtpErrorClassifier');
const logger = require('../utils/logger');
const { EMAIL_QUEUE_NAME } = require('../queues/emailQueue');
const { isPlanExpired } = require('../middleware/planCheck.middleware');

// SMTP timeout configuration (ms)
const SMTP_CONNECTION_TIMEOUT = 30000;
const SMTP_SOCKET_TIMEOUT = 60000;
const SMTP_GREETING_TIMEOUT = 30000;

// Per-mailbox rate limit (emails per minute). 0 disables the limit.
const MAILBOX_RATE_PER_MINUTE =
  parseInt(process.env.MAILBOX_RATE_PER_MINUTE, 10) || 60;

// Per-provider transporter pool keyed by provider id.
// A single entry is re-used for all jobs routed through the same provider.
const transporterPool = new Map();

/**
 * Mirror the email_logs terminal state onto the Sent-folder row that
 * emailService.sendEmail created for mailbox-identity sends. No-op when
 * the job didn't originate from a mailbox (API-key domain sends).
 *
 * Called from every terminal path: success, preflight-block, permanent
 * failure, transient-exhausted. All invocations are fire-and-forget so a
 * Sent-row hiccup can't delay BullMQ cleanup.
 */
const syncMailboxSentRow = (mailboxId, emailLogId, status, messageId = null) => {
  if (!mailboxId) return;
  mailboxRepository
    .setStatusByEmailLogId(emailLogId, { status, messageId })
    .catch((err) =>
      logger.warn('Sent-folder status sync failed (non-fatal)', {
        emailLogId,
        mailboxId,
        status,
        error: err.message,
      }),
    );
};

/**
 * Build (or reuse) a Nodemailer transporter for a resolved SMTP config.
 */
const getProviderTransporter = (smtpConfig) => {
  const key = smtpConfig.providerId || `${smtpConfig.transport.host}:${smtpConfig.transport.port}`;
  if (transporterPool.has(key)) {
    return transporterPool.get(key);
  }

  const transporter = nodemailer.createTransport({
    ...smtpConfig.transport,
    connectionTimeout: SMTP_CONNECTION_TIMEOUT,
    socketTimeout: SMTP_SOCKET_TIMEOUT,
    greetingTimeout: SMTP_GREETING_TIMEOUT,
    pool: true,
    maxConnections: smtpConfig.maxConnections || 5,
    maxMessages: 100,
  });

  transporterPool.set(key, transporter);
  logger.info('Provider transporter created', {
    providerId: smtpConfig.providerId,
    providerName: smtpConfig.providerName,
    host: smtpConfig.transport.host,
    port: smtpConfig.transport.port,
  });
  return transporter;
};

/**
 * Fallback when no providers are registered for a domain — uses the global
 * SMTP config from environment variables. Keeps backwards compatibility.
 */
const getFallbackTransporter = async () => {
  if (transporterPool.has('__fallback__')) {
    return transporterPool.get('__fallback__');
  }

  let transporter;
  if (config.smtp.host) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.auth.user
        ? { user: config.smtp.auth.user, pass: config.smtp.auth.pass }
        : undefined,
      connectionTimeout: SMTP_CONNECTION_TIMEOUT,
      socketTimeout: SMTP_SOCKET_TIMEOUT,
      greetingTimeout: SMTP_GREETING_TIMEOUT,
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
    });
    logger.info('Fallback SMTP transporter created from config.smtp.*', {
      host: config.smtp.host,
      port: config.smtp.port,
    });
  } else {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
      connectionTimeout: SMTP_CONNECTION_TIMEOUT,
      socketTimeout: SMTP_SOCKET_TIMEOUT,
      greetingTimeout: SMTP_GREETING_TIMEOUT,
    });
    logger.info('Fallback using Ethereal test SMTP', { user: testAccount.user });
  }

  transporterPool.set('__fallback__', transporter);
  return transporter;
};

/**
 * Build the mailOptions object (common to all provider attempts).
 */
const processEmailJob = async (job) => {
  const { emailLogId, userId, ratePerSecond, domainId, from, to, subject, text, html } = job.data;

  // LAYER 3: Final safety gate - Check plan expiration at job execution
  // This prevents any expired-plan jobs from executing even if they reached the queue
  try {
    const userPlan = await userPlanRepository.getUserPlan(userId);
    if (!userPlan) {
      logger.warn('Worker: Job blocked - No plan found', {
        jobId: job.id,
        emailLogId,
        userId,
      });
      // Mark as failed and do NOT retry
      await emailLogRepository.updateStatus(emailLogId, {
        status: 'failed',
        errorMessage: 'Email blocked: No active subscription plan',
      });
      return { status: 'blocked', reason: 'NO_PLAN' };
    }

    if (isPlanExpired(userPlan.plan_expires_at)) {
      logger.warn('Worker: Job blocked - Plan expired', {
        jobId: job.id,
        emailLogId,
        userId,
        planId: userPlan.plan_id,
        expiredAt: userPlan.plan_expires_at,
      });
      // Mark as failed and do NOT retry
      await emailLogRepository.updateStatus(emailLogId, {
        status: 'failed',
        errorMessage: 'Email blocked: Subscription plan has expired',
      });
      return { status: 'blocked', reason: 'PLAN_EXPIRED' };
    }
  } catch (error) {
    // FAIL-CLOSED: If we can't verify plan status, block the job
    logger.error('Worker: Plan verification failed - blocking job', {
      jobId: job.id,
      emailLogId,
      userId,
      error: error.message,
    });
    await emailLogRepository.updateStatus(emailLogId, {
      status: 'failed',
      errorMessage: 'Email blocked: Unable to verify subscription status',
    });
    return { status: 'blocked', reason: 'PLAN_VERIFICATION_ERROR' };
  }

  logger.info('Processing email job', {
    jobId: job.id,
    emailLogId,
    from,
    to,
    attempt: job.attemptsMade + 1,
  });

  // --- Per-user rate limiting (token bucket) ---
  if (userId && ratePerSecond) {
    const rateResult = await rateLimiter.acquireToken(userId, ratePerSecond);

    if (!rateResult.allowed) {
      // Delay the job and retry instead of failing
      const delayMs = rateResult.retryAfterMs || 1000;
      logger.info('Rate limited — delaying job', {
        jobId: job.id,
        emailLogId,
        userId,
        delayMs,
      });
      await job.moveToDelayed(Date.now() + delayMs, job.token);
      // Throw a special error that BullMQ recognizes as a delay (not a failure)
      const err = new Error('Rate limited — job delayed');
      err.name = 'DelayedError';
      throw err;
    }
  }

  // --- Populate email_recipients junction table ---
  const recipients = Array.isArray(to) ? to : [to];
  try {
    await emailLogRepository.createRecipients(emailLogId, recipients);
  } catch (recipientErr) {
    logger.warn('Failed to create email_recipients entries (non-fatal)', {
      emailLogId,
      error: recipientErr.message,
    });
  }

  // --- Suppression Check ---
  const suppressedEntries = await suppressionRepository.findSuppressed(recipients);

  if (suppressedEntries.length > 0) {
    const suppressedEmails = suppressedEntries.map((e) => e.email);
    logger.warn('Recipients found in suppression list', {
      emailLogId,
      suppressedEmails,
      reasons: suppressedEntries.map((e) => e.reason),
    });

    // Mark as blocked
    await emailLogRepository.updateStatus(emailLogId, {
      status: 'failed',
      errorMessage: `Blocked: recipient(s) suppressed — ${suppressedEmails.join(', ')}`,
    });

    // Return without throwing so BullMQ doesn't retry
    return { status: 'blocked', suppressedEmails };
  }

  // --- Load DKIM signing config for this domain ---
  let dkimConfig;
  if (domainId) {
    dkimConfig = await dkimService.buildNodemailerDkim(domainId);
    if (dkimConfig) {
      logger.debug('DKIM signing enabled', {
        emailLogId,
        domainName: dkimConfig.domainName,
        selector: dkimConfig.keySelector,
      });
    } else {
      logger.warn('DKIM signing not available for domain', { emailLogId, domainId });
    }
  }

  // --- Send via SMTP ---
  const smtp = await getTransporter();

  const mailOptions = {
    from,
    to: recipients.join(', '),
    subject,
    text: text || undefined,
    html: html || undefined,
    headers: {},
  };

  // List-Unsubscribe (RFC 8058)
  if (config.unsubscribe && config.unsubscribe.baseUrl) {
    const unsubUrl = `${config.unsubscribe.baseUrl}/unsubscribe/${emailLogId}`;
    const domainPart = config.unsubscribe.baseUrl.replace(/^https?:\/\//, '').split('/')[0];
    const mailtoLink = `mailto:unsubscribe@${domainPart}?subject=Unsubscribe:${emailLogId}`;
    mailOptions.headers['List-Unsubscribe'] = `<${mailtoLink}>, <${unsubUrl}>`;
    mailOptions.headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }

  if (dkimConfig) {
    mailOptions.dkim = dkimConfig;
  }

  return mailOptions;
};

/**
 * A classification is "provider-level" if it's not clearly a recipient-side
 * hard bounce. Recipient-permanent errors (wrong address, no such user) have
 * nothing to do with the upstream SMTP's health, so they must NOT count
 * toward its circuit breaker.
 */
const isProviderLevelFailure = (classification) => {
  if (!classification) return true; // unknown → count it (conservative)
  return (
    classification.category !== 'permanent' &&
    classification.category !== 'suppress'
  );
};

/**
 * Attempt to send via a single provider. Returns { ok, info?, error? }.
 * Also updates:
 *   • Long-term DB counters (providers.failure_count / last_success_at / …).
 *   • Redis circuit-breaker sliding window (5 fails / 60 s → trip).
 * `classification` is provided by the caller (lazy-computed on failure) so
 * the CB can skip recipient-permanent errors.
 */
const sendViaProvider = async (smtpConfig, mailOptions, emailLogId) => {
  const transporter = smtpConfig.providerId
    ? getProviderTransporter(smtpConfig)
    : await getFallbackTransporter();

  try {
    const info = await transporter.sendMail(mailOptions);
    if (smtpConfig.providerId) {
      // Both stores in parallel; success clears the CB's sliding window too.
      providerRepository.recordSuccess(smtpConfig.providerId).catch((err) =>
        logger.warn('Failed to record provider success (DB)', { error: err.message }),
      );
      circuitBreaker.recordSuccess(smtpConfig.providerId).catch((err) =>
        logger.warn('Failed to clear circuit breaker (Redis)', { error: err.message }),
      );
    }
    return { ok: true, info, smtpConfig };
  } catch (error) {
    const classification = classifySmtpError(error);

    if (smtpConfig.providerId) {
      // DB-side counters — always recorded.
      providerRepository.recordFailure(smtpConfig.providerId).catch((err) =>
        logger.warn('Failed to record provider failure (DB)', { error: err.message }),
      );

      // Circuit-breaker — only for provider-level failures.
      if (isProviderLevelFailure(classification)) {
        try {
          const cbResult = await circuitBreaker.recordFailure(smtpConfig.providerId);
          if (cbResult.tripped) {
            logger.warn('Provider disabled by circuit breaker', {
              providerId: smtpConfig.providerId,
              providerName: smtpConfig.providerName,
              failureCount: cbResult.failureCount,
              cooldownSec: cbResult.cooldownSec,
            });
          }
        } catch (err) {
          logger.warn('Circuit breaker recordFailure error (fail-open)', {
            error: err.message,
          });
        }
      }
    }

    logger.warn('SMTP send attempt failed — will try next provider if available', {
      emailLogId,
      providerId: smtpConfig.providerId,
      providerName: smtpConfig.providerName,
      category: classification.category,
      error: error.message,
    });
    return { ok: false, error, classification, smtpConfig };
  }
};

/**
 * Plan / suppression / rate-limit preflight. Returns an object describing
 * whether the job should proceed and the parsed recipients array.
 */
const preflight = async (job) => {
  const { emailLogId, userId, ratePerSecond, mailboxId, to } = job.data;

  // Plan expiration guard (fail-closed)
  try {
    const userPlan = await userPlanRepository.getUserPlan(userId);
    if (!userPlan) {
      await emailLogRepository.updateStatus(emailLogId, {
        status: 'failed',
        errorMessage: 'Email blocked: No active subscription plan',
      });
      return { blocked: true, reason: 'NO_PLAN' };
    }

    if (isPlanExpired(userPlan.plan_expires_at)) {
      await emailLogRepository.updateStatus(emailLogId, {
        status: 'failed',
        errorMessage: 'Email blocked: Subscription plan has expired',
      });
      return { blocked: true, reason: 'PLAN_EXPIRED' };
    }
  } catch (error) {
    logger.error('Worker: Plan verification failed — blocking job', {
      emailLogId,
      error: error.message,
    });
    await emailLogRepository.updateStatus(emailLogId, {
      status: 'failed',
      errorMessage: 'Email blocked: Unable to verify subscription status',
    });
    return { blocked: true, reason: 'PLAN_VERIFICATION_ERROR' };
  }

  // Per-user rate limiting (delay, not fail)
  if (userId && ratePerSecond) {
    const rateResult = await rateLimiter.acquireToken(userId, ratePerSecond);
    if (!rateResult.allowed) {
      const delayMs = rateResult.retryAfterMs || 1000;
      await job.moveToDelayed(Date.now() + delayMs, job.token);
      const err = new Error('Rate limited — job delayed');
      err.name = 'DelayedError';
      throw err;
    }
  }

  // Per-mailbox per-minute rate limiting (reject, not delay).
  // Keyed in Redis as `rate:mailbox:{mailboxId}`.
  if (mailboxId && MAILBOX_RATE_PER_MINUTE > 0) {
    const mbxRate = await rateLimiter.acquireMailboxToken(mailboxId, MAILBOX_RATE_PER_MINUTE);
    if (!mbxRate.allowed) {
      const retryAfterSec = Math.ceil((mbxRate.retryAfterMs || 1000) / 1000);
      logger.warn('Mailbox rate exceeded — rejecting send', {
        emailLogId,
        mailboxId,
        perMinute: MAILBOX_RATE_PER_MINUTE,
        retryAfterSec,
      });
      await emailLogRepository.updateStatus(emailLogId, {
        status: 'failed',
        errorMessage: `429 Mailbox rate exceeded (limit: ${MAILBOX_RATE_PER_MINUTE}/min, retry in ${retryAfterSec}s)`,
      });
      return {
        blocked: true,
        reason: 'MAILBOX_RATE_EXCEEDED',
        retryAfterSec,
      };
    }
  }

  // Suppression check
  const recipients = Array.isArray(to) ? to : [to];
  const suppressedEntries = await suppressionRepository.findSuppressed(recipients);
  if (suppressedEntries.length > 0) {
    const suppressedEmails = suppressedEntries.map((e) => e.email);
    await emailLogRepository.updateStatus(emailLogId, {
      status: 'failed',
      errorMessage: `Blocked: recipient(s) suppressed — ${suppressedEmails.join(', ')}`,
    });
    return { blocked: true, reason: 'SUPPRESSED', suppressedEmails };
  }

  return { blocked: false, recipients };
};

/**
 * Process a single email job.
 * Multi-provider failover loop — each provider gets one attempt per BullMQ
 * retry cycle. Permanent classifier errors (e.g. 5xx mailbox-unknown) skip
 * the loop entirely and let BullMQ's retry machinery take over only if the
 * classifier says shouldRetry=true.
 */
const processEmailJob = async (job) => {
  const {
    emailLogId,
    userId,
    domainId,
    mailboxId,
    from,
    subject,
    text,
    html,
  } = job.data;


  for (const recipientEmail of recipients) {
    emailLogRepository.updateRecipientStatus(emailLogId, recipientEmail, { status: 'sent' }).catch((err) => {
      logger.warn('Failed to update recipient status (non-fatal)', { emailLogId, email: recipientEmail, error: err.message });
    });

  }


  logger.info('Email sent by worker', {
    jobId: job.id,
    emailLogId,
    from,
    attempt: job.attemptsMade + 1,
  });

  // ─── Preflight gates ─────────────────────────────────────────
  const pre = await preflight(job);
  if (pre.blocked) {
    // Mailbox-identity sends have a corresponding Sent-folder row — flip it
    // to `failed` so the webmail UI reflects reality instead of showing a
    // never-ending "queued" message.
    syncMailboxSentRow(mailboxId, emailLogId, 'failed');
    const result = { status: 'blocked', reason: pre.reason };
    if (pre.retryAfterSec) result.retryAfterSec = pre.retryAfterSec;
    if (pre.suppressedEmails) result.suppressedEmails = pre.suppressedEmails;
    return result;
  }
  const { recipients } = pre;

  // ─── DKIM signing ────────────────────────────────────────────
  let dkimConfig;
  if (domainId) {
    dkimConfig = await dkimService.buildNodemailerDkim(domainId);
  }

  // ─── Tracking injection (open pixel + link rewriting) ────────
  const tracked = await trackingService.injectTracking({
    emailLogId,
    html,
    text,
  });

  // ─── Resolve candidate providers for this domain ─────────────
  let providerChain = [];
  try {
    providerChain = domainId
      ? await providerRouting.listProvidersForDomain(domainId)
      : [];
  } catch (err) {
    logger.warn('Failed to resolve providers — falling back to env SMTP', {
      emailLogId,
      error: err.message,
    });
  }

  const attempts = providerChain.length > 0
    ? providerChain
    : [null]; // null == fallback env SMTP

  const mailOptions = buildMailOptions({
    from,
    recipients,
    subject,
    text: tracked.text,
    html: tracked.html,
    emailLogId,
    dkimConfig,
  });

  // ─── Failover loop ───────────────────────────────────────────
  // One attempt per provider per BullMQ cycle. A PERMANENT classification
  // (shouldRetry=false) aborts the chain immediately — see the post-loop
  // block below for the full reject/suppress/fail flow.
  let lastError = null;
  let lastClassification = null;
  let stoppedOnPermanent = false;
  const triedProviders = [];

  for (const smtpConfig of attempts) {
    const target = smtpConfig || {
      providerId: null,
      providerName: 'fallback-env-smtp',
      transport: {},
    };

    const result = await sendViaProvider(target, mailOptions, emailLogId);
    triedProviders.push({
      providerId: target.providerId,
      providerName: target.providerName,
      ok: result.ok,
    });

    if (result.ok) {
      // ─── Success ─────────────────────────────────────────────
      const updated = await emailLogRepository.updateStatus(emailLogId, {
        status: 'sent',
        smtpResponse: result.info.response || null,
        messageId: result.info.messageId || null,
      });

      // Mirror onto the Sent folder row with the real provider Message-ID.
      syncMailboxSentRow(mailboxId, emailLogId, 'sent', result.info.messageId || null);

      logger.info('Email sent', {
        jobId: job.id,
        emailLogId,
        messageId: result.info.messageId,
        providerId: target.providerId,
        providerName: target.providerName,
        attempt: job.attemptsMade + 1,
        providersTried: triedProviders.length,
      });

      webhookDispatcher.emitEvent({
        userId,
        eventType: 'email.sent',
        payload: {
          emailLogId,
          messageId: result.info.messageId,
          from,
          to: recipients,
          subject,
          providerId: target.providerId,
          providerName: target.providerName,
        },
      }).catch((err) =>
        logger.warn('webhook emit failed (email.sent)', { emailLogId, error: err.message }),
      );

      return {
        status: 'sent',
        messageId: result.info.messageId,
        emailLogId: updated.id,
        providerId: target.providerId,
        providerName: target.providerName,
        providersTried: triedProviders.length,
        dkimSigned: !!dkimConfig,
      };
    }

    // Classify this provider's failure.
    lastError = result.error;
    lastClassification = classifySmtpError(result.error);

    // ─── PERMANENT error policy ──────────────────────────────
    // Rule: if the classifier says the error is permanent (shouldRetry=false),
    // we must
    //   (1) abort the provider failover chain,
    //   (2) insert the recipient(s) into the suppression list,
    //   (3) mark the email as failed,
    //   (4) emit email.bounced (recipient-side) or email.failed (auth),
    //   (5) NOT let BullMQ retry the job.
    // Trying the same message against another SMTP would just re-produce the
    // same bounce and possibly damage sender reputation.
    if (!lastClassification.shouldRetry) {
      stoppedOnPermanent = true;
      logger.warn('Permanent SMTP error — aborting failover chain', {
        emailLogId,
        category: lastClassification.category,
        providerId: target.providerId,
        providerName: target.providerName,
        reason: lastClassification.reason,
      });
      break;
    }
    // Transient error — keep going and try the next provider in the chain.
  }

  // ─── All providers exhausted (or aborted on permanent) ───────
  const classification = lastClassification || classifySmtpError(lastError);
  // AUTH is permanent but is about OUR creds, not the recipient — never
  // suppress the recipient in that case.
  const isAuthFailure = classification.category === 'auth';
  const isRecipientPermanent = stoppedOnPermanent && !isAuthFailure;

  // ─── (2) Suppression list ───────────────────────────────────
  if (isRecipientPermanent && recipients.length > 0) {
    for (const email of recipients) {
      try {
        await suppressionRepository.add({
          email: email.toLowerCase(),
          reason: 'bounce',
          source: `smtp_error:${emailLogId}`,
        });
        logger.info('Recipient suppressed after permanent SMTP error', {
          emailLogId,
          email,
          category: classification.category,
        });
      } catch (suppressErr) {
        logger.error('Failed to insert recipient into suppression list', {
          emailLogId,
          email,
          error: suppressErr.message,
        });
      }
    }
  }

  // ─── (3) Mark email as failed ────────────────────────────────
  await emailLogRepository.updateStatus(emailLogId, {
    status: 'failed',
    errorMessage: `${classification.reason}: ${lastError?.message || 'unknown'}`,
    smtpResponse: lastError?.response || null,
  });

  // ─── (4) Webhook ────────────────────────────────────────────
  // email.bounced = permanent recipient-side failure (suppressed).
  // email.failed  = everything else (transient-exhausted, auth, unknown).
  const eventType = isRecipientPermanent ? 'email.bounced' : 'email.failed';
  webhookDispatcher
    .emitEvent({
      userId,
      eventType,
      payload: {
        emailLogId,
        from,
        to: recipients,
        subject,
        reason: classification.reason,
        category: classification.category,
        permanent: stoppedOnPermanent,
        suppressed: isRecipientPermanent,
        providersTried: triedProviders,
      },
    })
    .catch((err) =>
      logger.warn('webhook emit failed (failure)', { emailLogId, error: err.message }),
    );

  // ─── (5) Retry policy ───────────────────────────────────────
  // Permanent → terminal (return; no throw, so BullMQ does NOT retry).
  // Transient → throw so BullMQ schedules the next backoff attempt, where the
  // entire provider chain will be re-evaluated from scratch.
  if (stoppedOnPermanent) {
    // Terminal failure — flip the Sent-folder row to `failed`.
    syncMailboxSentRow(mailboxId, emailLogId, 'failed');
    return {
      status: 'failed',
      reason: classification.category,
      permanent: true,
      suppressed: isRecipientPermanent,
      providersTried: triedProviders,
    };
  }

  const retryStrategy = getRetryStrategy(job.attemptsMade);
  if (retryStrategy.shouldRetry && classification.shouldRetry) {
    // About to retry — leave the Sent-folder row in `queued` state so it
    // accurately reflects "not yet delivered". A later attempt will flip it.
    throw lastError;
  }

  // All retries exhausted — terminal failure.
  syncMailboxSentRow(mailboxId, emailLogId, 'failed');
  return {
    status: 'failed',
    reason: classification.category,
    permanent: false,
    suppressed: false,
    providersTried: triedProviders,
  };
};

/**
 * Create and start the email worker.
 */
const createEmailWorker = () => {
  const concurrency = parseInt(process.env.WORKER_CONCURRENCY, 10) || 5;

  const worker = new Worker(EMAIL_QUEUE_NAME, processEmailJob, {
    connection: redisConnection,
    concurrency,
    limiter: {
      max: parseInt(process.env.WORKER_RATE_MAX, 10) || 10,
      duration: parseInt(process.env.WORKER_RATE_DURATION, 10) || 1000,
    },
  });

  worker.on('completed', (job, result) => {
    logger.info('Email job completed', {
      jobId: job.id,
      emailLogId: job.data.emailLogId,
      status: result.status,
    });
  });

  worker.on('failed', async (job, err) => {
    if (err.name === 'DelayedError') return;

    logger.error('Email job failed', {
      jobId: job?.id,
      emailLogId: job?.data?.emailLogId,
      error: err.message,
      attempt: job?.attemptsMade,
      maxAttempts: job?.opts?.attempts,
    });

    if (job && job.attemptsMade >= (job.opts?.attempts || 8)) {
      try {
        await emailLogRepository.updateStatus(job.data.emailLogId, {
          status: 'failed',
          errorMessage: `All ${job.attemptsMade} retries exhausted: ${err.message}`,
        });
        // Mirror onto the Sent-folder row (no-op for API-key sends).
        syncMailboxSentRow(job.data.mailboxId, job.data.emailLogId, 'failed');
      } catch (updateErr) {
        logger.error('Failed to update email log after retries exhausted', {
          emailLogId: job.data.emailLogId,
          error: updateErr.message,
        });
      }
    }
  });

  worker.on('error', (err) => {
    logger.error('Email worker error', { error: err.message });
  });

  logger.info('Email worker started', {
    concurrency,
    queue: EMAIL_QUEUE_NAME,
    smtpTimeouts: {
      connection: SMTP_CONNECTION_TIMEOUT,
      socket: SMTP_SOCKET_TIMEOUT,
      greeting: SMTP_GREETING_TIMEOUT,
    },
  });

  return worker;
};

module.exports = { createEmailWorker, processEmailJob };
