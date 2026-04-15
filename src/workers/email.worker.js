/**
 * Email Worker
 * BullMQ worker that processes email jobs from the queue
 * Handles: SMTP sending, suppression checks, retries, status updates
 */

const { Worker } = require('bullmq');
const nodemailer = require('nodemailer');
const { redisConnection } = require('../config/redis');
const config = require('../config');
const emailLogRepository = require('../repositories/emailLogRepository');
const suppressionRepository = require('../repositories/suppressionRepository');
const logger = require('../utils/logger');
const { EMAIL_QUEUE_NAME } = require('../queues/emailQueue');

/**
 * Create SMTP transporter (shared across jobs)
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
    });
    logger.info('Worker SMTP transporter created', { host: config.smtp.host, port: config.smtp.port });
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
    });
    logger.info('Worker using Ethereal test SMTP', { user: testAccount.user });
  }

  return transporter;
};

/**
 * Process a single email job
 */
const processEmailJob = async (job) => {
  const { emailLogId, from, to, subject, text, html } = job.data;

  logger.info('Processing email job', {
    jobId: job.id,
    emailLogId,
    from,
    to,
    attempt: job.attemptsMade + 1,
  });

  // --- Suppression Check ---
  const recipients = Array.isArray(to) ? to : [to];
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

  // --- Send via SMTP ---
  const smtp = await getTransporter();

  const mailOptions = {
    from,
    to: recipients.join(', '),
    subject,
    text: text || undefined,
    html: html || undefined,
  };

  const info = await smtp.sendMail(mailOptions);

  // Update log to sent
  const updated = await emailLogRepository.updateStatus(emailLogId, {
    status: 'sent',
    smtpResponse: info.response || null,
    messageId: info.messageId || null,
  });

  logger.info('Email sent by worker', {
    jobId: job.id,
    emailLogId,
    messageId: info.messageId,
    attempt: job.attemptsMade + 1,
  });

  return {
    status: 'sent',
    messageId: info.messageId,
    emailLogId: updated.id,
  };
};

/**
 * Create and start the email worker
 */
const createEmailWorker = () => {
  const worker = new Worker(EMAIL_QUEUE_NAME, processEmailJob, {
    connection: redisConnection,
    concurrency: 5,
  });

  worker.on('completed', (job, result) => {
    logger.info('Email job completed', {
      jobId: job.id,
      emailLogId: job.data.emailLogId,
      status: result.status,
    });
  });

  worker.on('failed', async (job, err) => {
    logger.error('Email job failed', {
      jobId: job?.id,
      emailLogId: job?.data?.emailLogId,
      error: err.message,
      attempt: job?.attemptsMade,
      maxAttempts: job?.opts?.attempts,
    });

    // If all retries exhausted, mark as permanently failed
    if (job && job.attemptsMade >= (job.opts?.attempts || 3)) {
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

  logger.info('Email worker started', { concurrency: 5, queue: EMAIL_QUEUE_NAME });

  return worker;
};

module.exports = { createEmailWorker, processEmailJob };
