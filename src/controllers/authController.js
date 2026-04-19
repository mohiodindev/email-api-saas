/**
 * Auth Controller
 * Handles HTTP request/response for authentication endpoints
 */

const authService = require('../services/authService');
const { success, created } = require('../utils/response');

const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const result = await authService.register({ name, email, password });

    const responseData = {
      message: 'Registration successful. Please check your email to verify your account.',
      user: result.user,
    };

    // Only include verification token in development for testing
    if (process.env.NODE_ENV !== 'production') {
      responseData.verificationToken = result.verificationToken;
    }

    return created(res, responseData);
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login({ email, password });

    return success(res, {
      message: 'Login successful.',
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.params;
    const user = await authService.verifyEmail(token);

    return success(res, {
      message: 'Email verified successfully.',
      user,
    });
  } catch (err) {
    next(err);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await authService.forgotPassword(email);

    // Always return success to prevent email enumeration
    const responseData = {
      message: 'If an account with that email exists, a password reset link has been sent.',
    };

    // Include token in development for testing
    if (result && process.env.NODE_ENV !== 'production') {
      responseData.resetToken = result.resetToken;
    }

    return success(res, responseData);
  } catch (err) {
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    await authService.resetPassword(token, password);

    return success(res, {
      message: 'Password reset successful. You can now login with your new password.',
    });
  } catch (err) {
    next(err);
  }
};

const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken: token } = req.body;
    const result = await authService.refreshToken(token);

    return success(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    const { refreshToken: token } = req.body;
    await authService.logout(token);

    return success(res, {
      message: 'Logged out successfully.',
    });
  } catch (err) {
    next(err);
  }
};

const getProfile = async (req, res, next) => {
  try {
    const profile = await authService.getProfile(req.user.id);

    return success(res, { user: profile });
  } catch (err) {
    next(err);
  }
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
