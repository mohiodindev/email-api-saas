/**
 * Plan Expiration Check Middleware
 * Enforces that users have an active, non-expired plan before allowing operations.
 * 
 * FAIL-CLOSED: If plan status cannot be verified, request is blocked.
 */

const userPlanRepository = require('../repositories/userPlanRepository');
const { AppError } = require('./errorHandler');
const logger = require('../utils/logger');

/**
 * Check if a plan is expired
 * @param {Date|string|null} expiresAt - Plan expiration date
 * @returns {boolean}
 */
const isPlanExpired = (expiresAt) => {
  if (!expiresAt) {
    return false; // No expiration = never expires
  }
  const expirationDate = new Date(expiresAt);
  const now = new Date();
  return expirationDate < now;
};

/**
 * Middleware to check user plan is valid and not expired
 * Applies to authenticated routes (JWT)
 */
const requireActivePlan = async (req, res, next) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      logger.error('Plan check middleware: No user ID in request', {
        requestId: req.requestId,
      });
      throw new AppError(
        'Authentication required.',
        401,
        'AUTH_REQUIRED',
      );
    }

    // Fetch user plan
    let userPlan;
    try {
      userPlan = await userPlanRepository.getUserPlan(userId);
    } catch (dbError) {
      logger.error('Plan check: Database error fetching plan', {
        userId,
        error: dbError.message,
        requestId: req.requestId,
      });
      // FAIL-CLOSED: Block on DB error
      throw new AppError(
        'Unable to verify subscription status. Please try again.',
        503,
        'PLAN_VERIFICATION_FAILED',
      );
    }

    // No plan assigned
    if (!userPlan) {
      logger.warn('Plan check: User has no plan assigned', {
        userId,
        requestId: req.requestId,
      });
      throw new AppError(
        'No subscription plan found. Please upgrade your account.',
        403,
        'NO_PLAN_ASSIGNED',
      );
    }

    // Check plan expiration
    if (isPlanExpired(userPlan.plan_expires_at)) {
      logger.warn('Plan check: User plan has expired', {
        userId,
        planId: userPlan.plan_id,
        planName: userPlan.plan_name,
        expiredAt: userPlan.plan_expires_at,
        requestId: req.requestId,
      });
      throw new AppError(
        'Your subscription has expired. Please renew to continue.',
        403,
        'PLAN_EXPIRED',
      );
    }

    // Plan is valid - attach to request for downstream use
    req.userPlan = userPlan;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to check API key user's plan is valid
 * Applies to API key authenticated routes
 */
const requireActivePlanForApiKey = async (req, res, next) => {
  try {
    const userId = req.apiKey?.userId;

    if (!userId) {
      logger.error('Plan check middleware: No user ID in API key request', {
        requestId: req.requestId,
      });
      throw new AppError(
        'Invalid API key authentication.',
        401,
        'INVALID_API_KEY_AUTH',
      );
    }

    // Fetch user plan
    let userPlan;
    try {
      userPlan = await userPlanRepository.getUserPlan(userId);
    } catch (dbError) {
      logger.error('Plan check: Database error fetching plan for API key', {
        userId,
        error: dbError.message,
        requestId: req.requestId,
      });
      // FAIL-CLOSED: Block on DB error
      throw new AppError(
        'Unable to verify subscription status. Please try again.',
        503,
        'PLAN_VERIFICATION_FAILED',
      );
    }

    // No plan assigned
    if (!userPlan) {
      logger.warn('Plan check: API key user has no plan assigned', {
        userId,
        apiKeyId: req.apiKey?.id,
        requestId: req.requestId,
      });
      throw new AppError(
        'No subscription plan found. Please upgrade your account.',
        403,
        'NO_PLAN_ASSIGNED',
      );
    }

    // Check plan expiration
    if (isPlanExpired(userPlan.plan_expires_at)) {
      logger.warn('Plan check: API key user plan has expired', {
        userId,
        apiKeyId: req.apiKey?.id,
        planId: userPlan.plan_id,
        planName: userPlan.plan_name,
        expiredAt: userPlan.plan_expires_at,
        requestId: req.requestId,
      });
      throw new AppError(
        'Your subscription has expired. Please renew to continue.',
        403,
        'PLAN_EXPIRED',
      );
    }

    // Plan is valid - attach to request
    req.userPlan = userPlan;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  requireActivePlan,
  requireActivePlanForApiKey,
  isPlanExpired,
};
