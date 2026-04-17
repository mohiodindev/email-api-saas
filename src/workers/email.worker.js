/**
 * Email Worker
 * BullMQ worker that processes email jobs from the queue
 * Handles: per-user rate limiting, DKIM signing, SMTP sending,
 *          suppression checks, retries, status updates
 */

const { Worker } = require('bullmq');
const nodemailer = require('nodemailer');
const { redisConnection } = require('../config/redis');
const config = require('../config');
const emailLogRepository = require('../repositories/emailLogRepository');
const suppressionRepository = require('../repositories/suppressionRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const rateLimiter = require('../services/rateLimiter.service');
const dkimService = require('../services/dkim.service');
const { classifySmtpError, getRetryStrategy } = require('../utils/smtpErrorClassifier');
const logger = require('../utils/logger');
const { EMAIL_QUEUE_NAME } = require('../queues/emailQueue');
const { isPlanExpired } = require('../middleware/planCheck.middleware');

// SMTP timeout configuration (milliseconds)
const SMTP_CONNECTION_TIMEOUT = 30000; // 30s to establish connection
const SMTP_SOCKET_TIMEOUT = 60000;     // 60s for socket inactivity
const SMTP_GREETING_TIMEOUT = 30000;   // 30s for initial SMTP greeting

/**
 * Create SMTP transporter with timeout safety (shared across jobs)
 */
let transporter = null;

const getTransporter = async () => {
  if (transporter) {
    return transporter;
  }

  if (config.smtp.host) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.auth.user ? {
        user: config.smtp.auth.user,
        pass: config.smtp.auth.pass,
      } : undefined,
      connectionTimeout: SMTP_CONNECTION_TIMEOUT,
      socketTimeout: SMTP_SOCKET_TIMEOUT,
      greetingTimeout: SMTP_GREETING_TIMEOUT,
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
    });
    logger.info('Worker SMTP transporter created', {
      host: config.smtp.host,
      port: config.smtp.port,
      connectionTimeout: SMTP_CONNECTION_TIMEOUT,
      socketTimeout: SMTP_SOCKET_TIMEOUT,
    });
  } else {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
      connectionTimeout: SMTP_CONNECTION_TIMEOUT,
      socketTimeout: SMTP_SOCKET_TIMEOUT,
      greetingTimeout: SMTP_GREETING_TIMEOUT,
    });
    logger.info('Worker using Ethereal test SMTP', { user: testAccount.user });
  }

  return transporter;
};

/**
 * Process a single email job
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

  // TASK 3: List-Unsubscribe Enforcement (RFC 8058)
  // Every email MUST include both mailto and https options
  if (config.unsubscribe && config.unsubscribe.baseUrl) {
    const unsubUrl = `${config.unsubscribe.baseUrl}/unsubscribe/${emailLogId}`;
    // Create mailto link (RFC 2368)
    const unsubEmail = `unsubscribe@${config.unsubscribe.baseUrl.replace(/^https?:\/\//, '').split('/')[0]}`;
    const mailtoLink = `mailto:${unsubEmail}?subject=Unsubscribe:${emailLogId}`;
    
    // Combined List-Unsubscribe with both mailto and https (RFC 8058)
    mailOptions.headers['List-Unsubscribe'] = `<${mailtoLink}>, <${unsubUrl}>`;
    mailOptions.headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    
    // Additional deliverability headers
    mailOptions.headers['Precedence'] = 'bulk';
    
    logger.debug('List-Unsubscribe headers added', { emailLogId, unsubUrl });
  }

  // Apply DKIM signing if available
  if (dkimConfig) {
    mailOptions.dkim = dkimConfig;
  }

  let info;
  try {
    info = await smtp.sendMail(mailOptions);
  } catch (smtpError) {
    // TASK 4: SMTP Error Classification
    const classification = classifySmtpError(smtpError);
    
    logger.warn('SMTP send failed - classified', {
      emailLogId,
      category: classification.category,
      shouldRetry: classification.shouldRetry,
      shouldSuppress: classification.shouldSuppress,
      error: smtpError.message,
    });

    // If should suppress, add to suppression list
    if (classification.shouldSuppress && recipients.length > 0) {
      for (const email of recipients) {
        try {
          await suppressionRepository.add({
            email: email.toLowerCase(),
            reason: 'bounce',
            source: `smtp_error:${emailLogId}`,
          });
          logger.info('Recipient suppressed due to permanent SMTP error', { email, emailLogId });
        } catch (suppressErr) {
          logger.error('Failed to suppress after SMTP error', { email, error: suppressErr.message });
        }
      }
    }

    // Update log with classification details
    await emailLogRepository.updateStatus(emailLogId, {
      status: 'failed',
      errorMessage: `${classification.reason}: ${smtpError.message}`,
      smtpResponse: smtpError.response || null,
    });

    // Determine if we should retry or fail permanently
    if (classification.shouldRetry) {
      const retryStrategy = getRetryStrategy(job.attemptsMade);
      if (retryStrategy.shouldRetry) {
        // Let BullMQ handle the retry
        throw smtpError;
      }
    }

    // Don't retry - return blocked status
    return { 
      status: 'failed', 
      reason: classification.category,
      permanent: !classification.shouldRetry,
    };
  }

  // Update log to sent
  const updated = await emailLogRepository.updateStatus(emailLogId, {
    status: 'sent',
    smtpResponse: info.response || null,
    messageId: info.messageId || null,
  });

  // Update per-recipient status to sent
  for (const recipientEmail of recipients) {
    emailLogRepository.updateRecipientStatus(emailLogId, recipientEmail, { status: 'sent' }).catch((err) => {
      logger.warn('Failed to update recipient status (non-fatal)', { emailLogId, email: recipientEmail, error: err.message });
    });
  }

  logger.info('Email sent by worker', {
    jobId: job.id,
    emailLogId,
    messageId: info.messageId,
    dkimSigned: !!dkimConfig,
    attempt: job.attemptsMade + 1,
  });

  return {
    status: 'sent',
    messageId: info.messageId,
    emailLogId: updated.id,
    dkimSigned: !!dkimConfig,
  };
};

/**
 * Create and start the email worker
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
    // Don't log rate-limit delays as failures
    if (err.name === 'DelayedError') {
      return;
    }

    logger.error('Email job failed', {
      jobId: job?.id,
      emailLogId: job?.data?.emailLogId,
      error: err.message,
      attempt: job?.attemptsMade,
      maxAttempts: job?.opts?.attempts,
    });

    // If all retries exhausted, mark as permanently failed
    if (job && job.attemptsMade >= (job.opts?.attempts || 8)) {
      try {
        await emailLogRepository.updateStatus(job.data.emailLogId, {
          status: 'failed',
          errorMessage: `All ${job.attemptsMade} retries exhausted: ${err.message}`,
        });
        logger.error('Email permanently failed after all retries', {
          emailLogId: job.data.emailLogId,
          attempts: job.attemptsMade,
        });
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
