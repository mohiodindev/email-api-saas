/**
 * Admin Auth Service
 * Handles admin login, logout, and profile retrieval.
 * Uses separate JWT secret from user auth system.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../../config/database');
const config = require('../../config');
const tokenBlacklist = require('../../services/tokenBlacklist.service');
const { AppError } = require('../../middleware/errorHandler');
const logger = require('../../utils/logger');

/**
 * Admin login — validate credentials, return JWT
 */
const login = async (email, password) => {
  if (!email || !password) {
    throw new AppError('Email and password are required.', 400, 'VALIDATION_ERROR');
  }

  const result = await query(
    `SELECT id, email, password_hash, role, is_active
     FROM admin_users WHERE email = $1`,
    [email.toLowerCase().trim()],
  );

  const admin = result.rows[0];
  if (!admin) {
    throw new AppError('Invalid email or password.', 401, 'ADMIN_AUTH_FAILED');
  }

  if (!admin.is_active) {
    throw new AppError('Admin account is deactivated.', 403, 'ADMIN_DEACTIVATED');
  }

  const validPassword = await bcrypt.compare(password, admin.password_hash);
  if (!validPassword) {
    throw new AppError('Invalid email or password.', 401, 'ADMIN_AUTH_FAILED');
  }

  // Update last_login_at
  await query(
    'UPDATE admin_users SET last_login_at = NOW() WHERE id = $1',
    [admin.id],
  );

  // Generate admin JWT with separate secret
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      id: admin.id,
      email: admin.email,
      role: admin.role,
      type: 'admin',
      jti,
    },
    config.admin.jwtSecret,
    { expiresIn: config.admin.jwtExpiresIn },
  );

  logger.info('Admin login successful', { adminId: admin.id, email: admin.email, role: admin.role });

  return {
    token,
    admin: {
      id: admin.id,
      email: admin.email,
      role: admin.role,
    },
  };
};

/**
 * Admin logout — blacklist the JWT
 */
const logout = async (jti, exp) => {
  if (jti && exp) {
    await tokenBlacklist.blacklist(jti, exp);
    logger.info('Admin token blacklisted', { jti });
  }
};

/**
 * Get admin profile by ID
 */
const getMe = async (adminUserId) => {
  const result = await query(
    `SELECT id, email, role, is_active, last_login_at, created_at, updated_at
     FROM admin_users WHERE id = $1`,
    [adminUserId],
  );

  if (!result.rows[0]) {
    throw new AppError('Admin user not found.', 404, 'ADMIN_NOT_FOUND');
  }

  return result.rows[0];
};

module.exports = { login, logout, getMe };
