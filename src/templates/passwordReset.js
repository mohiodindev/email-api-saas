/**
 * Password Reset Template
 *
 * Branded HTML email sent when a user requests a password reset.
 * Contains a CTA button linking to the reset form.
 */

const { wrapInLayout, button } = require('./base');

/**
 * Render the password reset email.
 *
 * @param {object} opts
 * @param {string} opts.resetUrl - Full password reset URL (with token)
 * @returns {{ subject: string, html: string, text: string }}
 */
const render = ({ resetUrl }) => {
  const subject = 'Reset your password';

  const html = wrapInLayout({
    title: subject,
    preheader: 'You requested a password reset for your account.',
    body: `
      <h1 style="margin:0 0 16px; font-size:22px; font-weight:700; color:#1F2937;">
        ${subject}
      </h1>
      <p style="margin:0 0 24px;">
        We received a request to reset your password. Click the button below to
        choose a new one.
      </p>
      ${button('Reset Password', resetUrl)}
      <p style="margin:24px 0 0; font-size:14px; color:#6B7280;">
        If the button doesn&#39;t work, copy and paste this URL into your browser:
      </p>
      <p style="margin:4px 0 0; font-size:13px; word-break:break-all; color:#2563EB;">
        <a href="${resetUrl}" style="color:#2563EB;">${resetUrl}</a>
      </p>
      <p style="margin:24px 0 0; font-size:14px; color:#6B7280;">
        This link expires in <strong>1 hour</strong>. If you didn&#39;t request a
        password reset, you can safely ignore this email &mdash; your password won&#39;t
        be changed.
      </p>
    `,
  });

  const text = [
    'You requested a password reset.',
    '',
    'Use this link to reset your password:',
    resetUrl,
    '',
    'This link expires in 1 hour.',
    'If you didn\'t request this, ignore this email.',
  ].join('\n');

  return { subject, html, text };
};

module.exports = { render };
