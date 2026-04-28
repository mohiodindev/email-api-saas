/**
 * Welcome Email Template
 *
 * Branded HTML email sent after a user successfully verifies their account.
 * Points them to the API docs and getting-started guide.
 */

const { wrapInLayout, button } = require('./base');

/**
 * Render the welcome email.
 *
 * @param {object} opts
 * @param {string} opts.name      - User's display name
 * @param {string} opts.docsUrl   - URL to API documentation
 * @returns {{ subject: string, html: string, text: string }}
 */
const render = ({ name, docsUrl }) => {
  const subject = 'Welcome to Email API!';
  const greeting = name ? `Hi ${name},` : 'Hi,';

  const html = wrapInLayout({
    title: subject,
    preheader: 'Your account is verified and ready to go.',
    body: `
      <h1 style="margin:0 0 16px; font-size:22px; font-weight:700; color:#1F2937;">
        Welcome aboard!
      </h1>
      <p style="margin:0 0 8px;">${greeting}</p>
      <p style="margin:0 0 24px;">
        Your email has been verified and your account is now active. Here&#39;s how to
        get started:
      </p>
      <ol style="margin:0 0 24px; padding-left:20px; line-height:28px;">
        <li><strong>Add a domain</strong> &mdash; register and verify your sending domain.</li>
        <li><strong>Create an API key</strong> &mdash; generate a key for your verified domain.</li>
        <li><strong>Send your first email</strong> &mdash; call <code>POST /api/v1/send-email</code>.</li>
      </ol>
      ${docsUrl ? button('View API Docs', docsUrl) : ''}
      <p style="margin:24px 0 0; font-size:14px; color:#6B7280;">
        Need help? Reply to this email and we&#39;ll get back to you.
      </p>
    `,
  });

  const text = [
    `${greeting}`,
    '',
    'Your email has been verified and your account is now active.',
    '',
    'Getting started:',
    '1. Add a domain - register and verify your sending domain.',
    '2. Create an API key - generate a key for your verified domain.',
    '3. Send your first email - call POST /api/v1/send-email.',
    '',
    docsUrl ? `API Docs: ${docsUrl}` : '',
    '',
    'Need help? Reply to this email and we\'ll get back to you.',
  ].join('\n');

  return { subject, html, text };
};

module.exports = { render };
