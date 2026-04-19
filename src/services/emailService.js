/**
 * Email Service
 * Business logic for email sending pipeline
 * Handles rate limiting, plan limit checks, queuing via BullMQ, and logging
 */

const emailLogRepository = require('../repositories/emailLogRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const quotaService = require('./quota.service');
const { addEmailJob } = require('../queues/emailQueue');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { isPlanExpired } = require('../middleware/planCheck.middleware');

/**
 * Queue an email for sending via BullMQ
 * Validates plan limits, creates log entry, and pushes job to Redis queue
 */
const sendEmail = async ({ userId, domainId, domainName, apiKeyId, from, to, subject, text, html }) => {
  // Check plan limits and expiration
  const userPlan = await userPlanRepository.getUserPlan(userId);
  if (!userPlan) {
    throw new AppError('No active plan found. Please contact support.', 403, 'NO_ACTIVE_PLAN');
  }

  // ENFORCEMENT: Check plan expiration (Layer 2 - Service layer protection)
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

  // Validate "from" email matches the API key's domain
  const fromDomain = from.split('@')[1];
  if (fromDomain !== domainName) {
    throw new AppError(
      `The "from" address must use the domain "${domainName}" associated with this API key.`,
      400,
      'DOMAIN_MISMATCH',
    );
  }

  // Check recipients limit
  const recipients = Array.isArray(to) ? to : [to];
  if (recipients.length > userPlan.max_recipients_per_email) {
    throw new AppError(
      `Too many recipients. Your ${userPlan.plan_name} plan allows ${userPlan.max_recipients_per_email} recipient(s) per email.`,
      400,
      'RECIPIENT_LIMIT_EXCEEDED',
    );
  }

  // Atomic quota check-and-increment via Redis (replaces SQL COUNT race condition)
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

  // Create email log entry with status = queued
  let emailLog;
  try {
    emailLog = await emailLogRepository.create({
      userId,
      domainId,
      apiKeyId,
      fromEmail: from,
      toEmail: recipients.join(', '),
      subject,
    });
  } catch (err) {
    // Roll back quota counters if log creation fails
    await quotaService.decrementCounters(userId);
    throw err;
  }

  logger.info('Email queued', { emailLogId: emailLog.id, from, to: recipients, subject });

  // Push job into Redis queue (worker will handle SMTP sending + suppression check)
  // Include userId and plan rate for worker-level rate limiting
  const job = await addEmailJob({
    emailLogId: emailLog.id,
    userId,
    ratePerSecond: userPlan.rate_limit_per_second,
    domainId,
    from,
    to: recipients,
    subject,
    text: text || null,
    html: html || null,
  });

  return {
    emailLog,
    jobId: job.id,
  };
};

/**
 * Get email log by ID
 */
const getEmailLog = async (userId, logId) => {
  const log = await emailLogRepository.findByIdAndUserId(logId, userId);
  if (!log) {
    throw new AppError('Email log not found.', 404, 'EMAIL_LOG_NOT_FOUND');
  }
  return log;
};

/**
 * List email logs for a user with optional filters
 */
const listEmailLogs = async (userId, { limit, offset, status, domainId } = {}) => {
  return emailLogRepository.findAllByUserId(userId, { limit, offset, status, domainId });
};

module.exports = {
  sendEmail,
  getEmailLog,
  listEmailLogs,
};
