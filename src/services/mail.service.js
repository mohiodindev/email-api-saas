/**
 * Mail Service
 * Sends transactional emails (verification, password reset) via Nodemailer.
 * Uses the same SMTP config as the email worker.
 */

const nodemailer = require('nodemailer');
const config = require('../config');
const logger = require('../utils/logger');

let transporter = null;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.auth.user
        ? { user: config.smtp.auth.user, pass: config.smtp.auth.pass }
        : undefined,
      tls: { rejectUnauthorized: config.env === 'production' },
    });
  }
  return transporter;
};

const FROM_ADDRESS = process.env.SYSTEM_FROM_EMAIL || 'noreply@localhost';

/**
 * Send an email verification link.
 * @param {string} to - Recipient email
 * @param {string} name - User's name
 * @param {string} token - Raw verification token
 */
const sendVerificationEmail = async (to, name, token) => {
  const baseUrl = config.unsubscribe.baseUrl;
  const verifyUrl = `${baseUrl}/api/v1/auth/verify/${token}`;

  const mailOptions = {
    from: FROM_ADDRESS,
    to,
    subject: 'Verify your email address',
    text: `Hi ${name},\n\nPlease verify your email by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.\n`,
    html: `<p>Hi ${name},</p><p>Please verify your email by clicking the link below:</p><p><a href="${verifyUrl}">Verify Email</a></p><p>This link expires in 24 hours.</p>`,
  };

  try {
    const info = await getTransporter().sendMail(mailOptions);
    logger.info('Verification email sent', { to, messageId: info.messageId });
    return info;
  } catch (err) {
    logger.error('Failed to send verification email', { to, error: err.message });
    // Non-fatal — user can request a new one
    return null;
  }
};

/**
 * Send a password reset link.
 * @param {string} to - Recipient email
 * @param {string} token - Raw reset token
 */
const sendPasswordResetEmail = async (to, token) => {
  const baseUrl = config.unsubscribe.baseUrl;
  const resetUrl = `${baseUrl}/reset-password?token=${token}`;

  const mailOptions = {
    from: FROM_ADDRESS,
    to,
    subject: 'Reset your password',
    text: `You requested a password reset.\n\nUse this link to reset your password:\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't request this, ignore this email.\n`,
    html: `<p>You requested a password reset.</p><p><a href="${resetUrl}">Reset Password</a></p><p>This link expires in 1 hour. If you didn't request this, ignore this email.</p>`,
  };

  try {
    const info = await getTransporter().sendMail(mailOptions);
    logger.info('Password reset email sent', { to, messageId: info.messageId });
    return info;
  } catch (err) {
    logger.error('Failed to send password reset email', { to, error: err.message });
    return null;
  }
};

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
};
