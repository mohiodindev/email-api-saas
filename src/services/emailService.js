/**
 * Email Service
 * Business logic for email sending pipeline
 * Handles rate limiting, plan limit checks, SMTP sending, and logging
 */

const nodemailer = require('nodemailer');
const config = require('../config');
const emailLogRepository = require('../repositories/emailLogRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

/**
 * Create SMTP transporter
 * In development, uses a test account if no SMTP configured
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
    logger.info('SMTP transporter created', { host: config.smtp.host, port: config.smtp.port });
  } else {
    // Development: use Nodemailer's built-in test SMTP (Ethereal)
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
    logger.info('Using Ethereal test SMTP', { user: testAccount.user });
  }

  return transporter;
};

/**
 * Send an email via the API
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

  // Create email log entry (queued)
  const emailLog = await emailLogRepository.create({
    userId,
    domainId,
    apiKeyId,
    fromEmail: from,
    toEmail: recipients.join(', '),
    subject,
  });

  logger.info('Email queued', { emailLogId: emailLog.id, from, to: recipients, subject });

  // Send via SMTP
  try {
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
    const updated = await emailLogRepository.updateStatus(emailLog.id, {
      status: 'sent',
      smtpResponse: info.response || null,
      messageId: info.messageId || null,
    });

    logger.info('Email sent', {
      emailLogId: emailLog.id,
      messageId: info.messageId,
      previewUrl: nodemailer.getTestMessageUrl(info) || null,
    });

    return {
      emailLog: updated,
      messageId: info.messageId,
      previewUrl: nodemailer.getTestMessageUrl(info) || null,
    };
  } catch (err) {
    // Update log to failed
    await emailLogRepository.updateStatus(emailLog.id, {
      status: 'failed',
      errorMessage: err.message,
    });

    logger.error('Email sending failed', { emailLogId: emailLog.id, error: err.message });

    throw new AppError(
      'Failed to send email. Please try again later.',
      502,
      'EMAIL_SEND_FAILED',
    );
  }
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
