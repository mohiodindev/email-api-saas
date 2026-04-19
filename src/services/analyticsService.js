/**
 * Analytics Service
 * Business logic for email analytics and reporting
 */

const analyticsRepository = require('../repositories/analyticsRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const suppressionRepository = require('../repositories/suppressionRepository');
const bounceService = require('./bounce.service');
const quotaService = require('./quota.service');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

/**
 * Get overview analytics — total counts by status
 */
const getOverview = async (userId, { startDate, endDate, domainId } = {}) => {
  const statusRows = await analyticsRepository.getStatusCounts(userId, { startDate, endDate, domainId });

  // Build overview object with all statuses defaulting to 0
  const overview = {
    total: 0,
    queued: 0,
    sent: 0,
    delivered: 0,
    bounced: 0,
    failed: 0,
  };

  statusRows.forEach((row) => {
    overview[row.status] = row.count;
    overview.total += row.count;
  });

  // Calculate rates
  const denominator = overview.total || 1;
  overview.deliveryRate = parseFloat(((overview.delivered / denominator) * 100).toFixed(2));
  overview.bounceRate = parseFloat(((overview.bounced / denominator) * 100).toFixed(2));
  overview.failureRate = parseFloat(((overview.failed / denominator) * 100).toFixed(2));

  return overview;
};

/**
 * Get daily email counts for time series charts
 */
const getDailyStats = async (userId, { startDate, endDate, domainId, days } = {}) => {
  // Default to last 30 days if no date range specified
  if (!startDate && !endDate && days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    startDate = d.toISOString().split('T')[0];
  } else if (!startDate && !endDate) {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    startDate = d.toISOString().split('T')[0];
  }

  const rows = await analyticsRepository.getDailyCounts(userId, { startDate, endDate, domainId });

  return {
    period: {
      startDate: startDate || null,
      endDate: endDate || null,
    },
    days: rows,
  };
};

/**
 * Get per-domain email stats
 */
const getDomainStats = async (userId, { startDate, endDate } = {}) => {
  const domains = await analyticsRepository.getDomainStats(userId, { startDate, endDate });

  return domains.map((d) => ({
    domainId: d.domain_id,
    domainName: d.domain_name,
    total: d.total,
    sent: d.sent,
    delivered: d.delivered,
    bounced: d.bounced,
    failed: d.failed,
    deliveryRate: d.total ? parseFloat(((d.delivered / d.total) * 100).toFixed(2)) : 0,
    bounceRate: d.total ? parseFloat(((d.bounced / d.total) * 100).toFixed(2)) : 0,
  }));
};

/**
 * Get plan usage statistics
 */
const getUsageStats = async (userId) => {
  const userPlan = await userPlanRepository.getUserPlan(userId);
  if (!userPlan) {
    throw new AppError('No active plan found.', 403, 'NO_ACTIVE_PLAN');
  }

  // Use Redis counters for real-time usage (consistent with enforcement)
  const usage = await quotaService.getUsage(userId);
  const dailyCount = usage.daily;
  const monthlyCount = usage.monthly;

  return {
    plan: {
      name: userPlan.plan_name,
      displayName: userPlan.display_name,
    },
    daily: {
      used: dailyCount,
      limit: userPlan.daily_email_limit,
      remaining: Math.max(0, userPlan.daily_email_limit - dailyCount),
      usagePercent: parseFloat(((dailyCount / userPlan.daily_email_limit) * 100).toFixed(2)),
    },
    monthly: {
      used: monthlyCount,
      limit: userPlan.monthly_email_limit,
      remaining: Math.max(0, userPlan.monthly_email_limit - monthlyCount),
      usagePercent: parseFloat(((monthlyCount / userPlan.monthly_email_limit) * 100).toFixed(2)),
    },
    limits: {
      maxRecipientsPerEmail: userPlan.max_recipients_per_email,
      ratePerSecond: userPlan.rate_limit_per_second,
      domainLimit: userPlan.domain_limit,
      apiKeyLimit: userPlan.api_key_limit,
      logRetentionDays: userPlan.log_retention_days,
    },
  };
};

/**
 * Get recent email activity
 */
const getRecentActivity = async (userId, limit = 10) => {
  return analyticsRepository.getRecentActivity(userId, Math.min(limit, 100));
};

/**
 * Get hourly distribution for a specific date
 */
const getHourlyDistribution = async (userId, date) => {
  return analyticsRepository.getHourlyDistribution(userId, date);
};

/**
 * Process email status webhook (delivery/bounce/complaint notifications)
 */
const processWebhook = async ({ messageId, status, smtpResponse, errorMessage, eventType }) => {
  const validStatuses = ['delivered', 'bounced', 'failed', 'complained'];
  if (!validStatuses.includes(status)) {
    throw new AppError(
      `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
      400,
      'INVALID_WEBHOOK_STATUS',
    );
  }

  if (!messageId) {
    throw new AppError('Message ID is required.', 400, 'MESSAGE_ID_REQUIRED');
  }

  const updated = await analyticsRepository.updateEmailStatus(messageId, {
    status,
    smtpResponse,
    errorMessage,
  });

  if (!updated) {
    throw new AppError('Email log not found for the given message ID.', 404, 'EMAIL_LOG_NOT_FOUND');
  }

  logger.info('Email status updated via webhook', {
    messageId,
    status,
    emailLogId: updated.id,
  });

  // TASK 1 & 2: Process bounces and complaints with suppression
  if (status === 'bounced' && updated.to_email) {
    const recipients = updated.to_email.split(',').map((e) => e.trim()).filter(Boolean);
    for (const email of recipients) {
      // Use bounce service for proper classification
      await bounceService.processBounce({
        email,
        messageId,
        smtpResponse,
        statusCode: smtpResponse?.substring(0, 3),
        userId: updated.user_id,
      });
    }
  }

  // TASK 2: Complaint handling (FBL - Feedback Loop)
  // Complaints are irreversible - immediate suppression
  if (status === 'complained' && updated.to_email) {
    const recipients = updated.to_email.split(',').map((e) => e.trim()).filter(Boolean);
    for (const email of recipients) {
      try {
        await suppressionRepository.add({
          email: email.toLowerCase(),
          reason: 'complaint',
          source: `complaint:${messageId}:${eventType || 'fbl'}`,
        });
        logger.warn('COMPLAINT: Email suppressed permanently', { 
          email, 
          messageId, 
          userId: updated.user_id,
          reason: 'Feedback loop complaint - irreversible',
        });
      } catch (err) {
        logger.error('Failed to suppress complained email', { email, error: err.message });
      }
    }
  }

  return updated;
};

module.exports = {
  getOverview,
  getDailyStats,
  getDomainStats,
  getUsageStats,
  getRecentActivity,
  getHourlyDistribution,
  processWebhook,
};
