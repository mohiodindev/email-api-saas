/**
 * Email Verification Template
 *
 * Branded HTML email sent when a new user registers.
 * Contains a CTA button linking to the verification endpoint.
 */

const { wrapInLayout, button } = require('./base');

/**
 * Render the verification email.
 *
 * @param {object} opts
 * @param {string} opts.name     - User's display name
 * @param {string} opts.verifyUrl - Full verification URL
 * @returns {{ subject: string, html: string, text: string }}
 */
const render = ({ name, verifyUrl }) => {
  const subject = 'Verify your email address';
  const greeting = name ? `Hi ${name},` : 'Hi,';

  const html = wrapInLayout({
    title: subject,
    preheader: 'Please verify your email to activate your account.',
    body: `
      <h1 style="margin:0 0 16px; font-size:22px; font-weight:700; color:#1F2937;">
        ${subject}
      </h1>
      <p style="margin:0 0 8px;">${greeting}</p>
      <p style="margin:0 0 24px;">
        Thanks for signing up! Click the button below to verify your email address
        and activate your account.
      </p>
      ${button('Verify Email', verifyUrl)}
      <p style="margin:24px 0 0; font-size:14px; color:#6B7280;">
        If the button doesn&#39;t work, copy and paste this URL into your browser:
      </p>
      <p style="margin:4px 0 0; font-size:13px; word-break:break-all; color:#2563EB;">
        <a href="${verifyUrl}" style="color:#2563EB;">${verifyUrl}</a>
      </p>
      <p style="margin:24px 0 0; font-size:14px; color:#6B7280;">
        This link expires in <strong>24 hours</strong>. If you didn&#39;t create an account,
        you can safely ignore this email.
      </p>
    `,
  });

  const text = [
    `${greeting}`,
    '',
    'Thanks for signing up! Please verify your email address by visiting:',
    verifyUrl,
    '',
    'This link expires in 24 hours.',
    '',
    'If you didn\'t create an account, you can safely ignore this email.',
  ].join('\n');

  return { subject, html, text };
};

module.exports = { render };
