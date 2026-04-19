/**
 * Auth Routes
 * POST /api/v1/auth/register     - Register new user
 * POST /api/v1/auth/login        - Login user
 * GET  /api/v1/auth/verify/:token - Verify email
 * POST /api/v1/auth/forgot-password - Request password reset
 * POST /api/v1/auth/reset-password  - Reset password with token
 * POST /api/v1/auth/refresh-token   - Refresh access token
 * GET  /api/v1/auth/profile         - Get current user profile (protected)
 */

const express = require('express');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { loginIpLimiter, loginEmailLimiter } = require('../middleware/loginLimiter');
const {
  validateRegister,
  validateLogin,
  validateVerifyEmail,
  validateForgotPassword,
  validateResetPassword,
  validateRefreshToken,
} = require('../validators/authValidator');

const router = express.Router();

// Public routes
router.post('/register', validateRegister, authController.register);
router.post('/login', loginIpLimiter, loginEmailLimiter, validateLogin, authController.login);
router.get('/verify/:token', validateVerifyEmail, authController.verifyEmail);
router.post('/forgot-password', validateForgotPassword, authController.forgotPassword);
router.post('/reset-password', validateResetPassword, authController.resetPassword);
router.post('/refresh-token', validateRefreshToken, authController.refreshToken);
router.post('/logout', validateRefreshToken, authController.logout);

// Protected routes
router.get('/profile', authenticate, authController.getProfile);

module.exports = router;
