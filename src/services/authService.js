/**
 * Auth Service
 * Business logic for authentication (register, login, verify, reset)
 */

const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/userRepository');
const userPlanRepository = require('../repositories/userPlanRepository');
const config = require('../config');
const { generateTokenPair, verifyToken } = require("../utils/jwt");
const { generateToken, hashToken } = require('../utils/crypto');
const tokenBlacklist = require('./tokenBlacklist.service');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const mailService = require('./mail.service');

const SALT_ROUNDS = 12;
const VERIFICATION_TOKEN_EXPIRY_HOURS = 24;
const RESET_TOKEN_EXPIRY_HOURS = 1;

/**
 * Register a new user
 */
const register = async ({ name, email, password }) => {
  // Check if user already exists
  const existingUser = await userRepository.findByEmail(email);
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_ALREADY_EXISTS');
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // Generate email verification token
  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const tokenExpires = new Date(Date.now() + VERIFICATION_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

  // Create user
  const user = await userRepository.create({
    name,
    email,
    passwordHash,
    emailVerificationToken: tokenHash,
    emailVerificationExpires: tokenExpires,
  });

  // Assign trial plan
  const trialPlan = await userPlanRepository.getTrialPlan();
  if (trialPlan) {
    await userPlanRepository.assignPlan(user.id, trialPlan.id);
  }

  logger.info('User registered', { userId: user.id, email: user.email });

  // Send verification email (non-blocking, best-effort)
  mailService.sendVerificationEmail(user.email, user.name, rawToken).catch(() => {});

  return {
    user,
    verificationToken: rawToken,
  };
};

/**
 * Login user
 */
const login = async ({ email, password }) => {
  const user = await userRepository.findByEmail(email);
  if (!user) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.is_active) {
    throw new AppError('Your account has been deactivated.', 403, 'ACCOUNT_DEACTIVATED');
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  // Update last login
  await userRepository.updateLastLogin(user.id);

  // Generate tokens
  const tokens = generateTokenPair(user);

  logger.info('User logged in', { userId: user.id, email: user.email });

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      email_verified: user.email_verified,
      created_at: user.created_at,
    },
    ...tokens,
  };
};

/**
 * Verify email with token
 */
const verifyEmail = async (token) => {
  const tokenHash = hashToken(token);

  const user = await userRepository.verifyEmail(tokenHash);
  if (!user) {
    throw new AppError('Invalid or expired verification token.', 400, 'INVALID_VERIFICATION_TOKEN');
  }

  logger.info('Email verified', { userId: user.id, email: user.email });

  return user;
};

/**
 * Request password reset
 */
const forgotPassword = async (email) => {
  // Always return success to prevent email enumeration
  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const tokenExpires = new Date(Date.now() + RESET_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

  const user = await userRepository.setPasswordResetToken(email, tokenHash, tokenExpires);

  if (user) {
    logger.info('Password reset requested', { userId: user.id });
  }

  // Send password reset email if user exists (non-blocking, best-effort)
  if (user) {
    mailService.sendPasswordResetEmail(user.email, rawToken).catch(() => {});
  }

  return user ? { resetToken: rawToken, userId: user.id } : null;
};

/**
 * Reset password with token
 */
const resetPassword = async (token, newPassword) => {
  const tokenHash = hashToken(token);

  const newPasswordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

  const user = await userRepository.resetPassword(tokenHash, newPasswordHash);
  if (!user) {
    throw new AppError('Invalid or expired reset token.', 400, 'INVALID_RESET_TOKEN');
  }

  logger.info('Password reset completed', { userId: user.id });

  return user;
};

/**
 * Refresh access token using refresh token
 */
const refreshToken = async (token) => {
  let decoded;
  try {
    decoded = verifyToken(token, config.jwt.refreshSecret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Refresh token has expired. Please login again.', 401, 'REFRESH_TOKEN_EXPIRED');
    }
    throw new AppError('Invalid refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (decoded.type !== 'refresh') {
    throw new AppError('Invalid token type. Refresh token required.', 401, 'INVALID_TOKEN_TYPE');
  }

  // Token rotation: check if this token has already been used (blacklisted)
  if (decoded.jti && await tokenBlacklist.isBlacklisted(decoded.jti)) {
    logger.warn('Reuse of blacklisted refresh token detected', { userId: decoded.id, jti: decoded.jti });
    throw new AppError('Refresh token has been revoked.', 401, 'REFRESH_TOKEN_REVOKED');
  }

  const user = await userRepository.findById(decoded.id);
  if (!user || !user.is_active) {
    throw new AppError('User not found or account deactivated.', 401, 'USER_NOT_FOUND');
  }

  // Blacklist the old refresh token so it can't be reused
  if (decoded.jti && decoded.exp) {
    await tokenBlacklist.blacklist(decoded.jti, decoded.exp);
  }

  const tokens = generateTokenPair(user);

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
    ...tokens,
  };
};

/**
 * Logout — blacklist the refresh token so it can't be reused
 */
const logout = async (token) => {
  if (!token) {
    throw new AppError('Refresh token is required.', 400, 'VALIDATION_ERROR');
  }

  let decoded;
  try {
    decoded = verifyToken(token, config.jwt.refreshSecret);
  } catch (err) {
    // Token is invalid or expired — effectively already logged out
    logger.info('Logout with invalid/expired token — no action needed');
    return;
  }

  if (decoded.jti && decoded.exp) {
    await tokenBlacklist.blacklist(decoded.jti, decoded.exp);
    logger.info('User logged out — refresh token blacklisted', { userId: decoded.id, jti: decoded.jti });
  }
};

/**
 * Get current user profile
 */
const getProfile = async (userId) => {
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const userPlan = await userPlanRepository.getUserPlan(userId);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    email_verified: user.email_verified,
    is_active: user.is_active,
    last_login_at: user.last_login_at,
    created_at: user.created_at,
    plan: userPlan ? {
      name: userPlan.plan_name,
      display_name: userPlan.display_name,
      daily_email_limit: userPlan.daily_email_limit,
      monthly_email_limit: userPlan.monthly_email_limit,
    } : null,
  };
};

module.exports = {
  register,
  login,
  verifyEmail,
  forgotPassword,
  resetPassword,
  refreshToken,
  logout,
  getProfile,
};
