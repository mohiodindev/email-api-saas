/**
 * Mail Service
 * Sends transactional emails (verification, password reset, welcome) via Nodemailer.
 * Uses branded HTML templates from src/templates/.
 */

const nodemailer = require('nodemailer');
const config = require('../config');
const logger = require('../utils/logger');
const verificationTemplate = require('../templates/verification');
const passwordResetTemplate = require('../templates/passwordReset');
const welcomeTemplate = require('../templates/welcome');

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

  const { subject, html, text } = verificationTemplate.render({ name, verifyUrl });

  const mailOptions = {
    from: FROM_ADDRESS,
    to,
    subject,
    text,
    html,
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

  const { subject, html, text } = passwordResetTemplate.render({ resetUrl });

  const mailOptions = {
    from: FROM_ADDRESS,
    to,
    subject,
    text,
    html,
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

/**
 * Send a welcome email after verification.
 * @param {string} to - Recipient email
 * @param {string} name - User's name
 */
const sendWelcomeEmail = async (to, name) => {
  const docsUrl = `${config.unsubscribe.baseUrl}/api/v1/api-docs`;
  const { subject, html, text } = welcomeTemplate.render({ name, docsUrl });

  const mailOptions = {
    from: FROM_ADDRESS,
    to,
    subject,
    text,
    html,
  };

  try {
    const info = await getTransporter().sendMail(mailOptions);
    logger.info('Welcome email sent', { to, messageId: info.messageId });
    return info;
  } catch (err) {
    logger.error('Failed to send welcome email', { to, error: err.message });
    return null;
  }
};

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
};
