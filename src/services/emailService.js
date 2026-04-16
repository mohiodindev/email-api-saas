/**
 * Email Service
 * Business logic for email sending pipeline
 * Handles rate limiting, plan limit checks, queuing via BullMQ, and logging
 */

const emailLogRepository = require('../repositories/emailLogRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const { addEmailJob } = require('../queues/emailQueue');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

/**
 * Queue an email for sending via BullMQ
 * Validates plan limits, creates log entry, and pushes job to Redis queue
 */
const sendEmail = async ({ userId, domainId, domainName, apiKeyId, from, to, subject, text, html }) => {
  // Check plan limits
  const userPlan = await userPlanRepository.getUserPlan(userId);
  if (!userPlan) {
    throw new AppError('No active plan found. Please contact support.', 403, 'NO_ACTIVE_PLAN');
  }

  // Check daily limit
  const dailyCount = await emailLogRepository.getDailyCount(userId);
  if (dailyCount >= userPlan.daily_email_limit) {
    throw new AppError(
      `Daily email limit reached. Your ${userPlan.plan_name} plan allows ${userPlan.daily_email_limit} emails per day.`,
      429,
      'DAILY_LIMIT_REACHED',
    );
  }

  // Check monthly limit
  const monthlyCount = await emailLogRepository.getMonthlyCount(userId);
  if (monthlyCount >= userPlan.monthly_email_limit) {
    throw new AppError(
      `Monthly email limit reached. Your ${userPlan.plan_name} plan allows ${userPlan.monthly_email_limit} emails per month.`,
      429,
      'MONTHLY_LIMIT_REACHED',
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

  // Create email log entry with status = queued
  const emailLog = await emailLogRepository.create({
    userId,
    domainId,
    apiKeyId,
    fromEmail: from,
    toEmail: recipients.join(', '),
    subject,
  });

  logger.info('Email queued', { emailLogId: emailLog.id, from, to: recipients, subject });

  // Push job into Redis queue (worker will handle SMTP sending + suppression check)
  const job = await addEmailJob({
    emailLogId: emailLog.id,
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
