/**
 * Base Email Template
 *
 * Provides a responsive, branded HTML wrapper used by all transactional emails.
 * Renders consistently across Gmail, Outlook, Apple Mail, and Yahoo.
 *
 * Usage:
 *   const { wrapInLayout } = require('./base');
 *   const html = wrapInLayout({ title, preheader, body });
 */

const BRAND = {
  name: 'Email API',
  color: '#2563EB',      // Primary blue
  colorDark: '#1D4ED8',  // Hover / darker variant
  bgColor: '#F3F4F6',    // Light grey background
  textColor: '#1F2937',  // Near-black text
  mutedColor: '#6B7280', // Grey muted text
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
};

/**
 * Wrap inner HTML content in a responsive email layout.
 *
 * @param {object}  opts
 * @param {string}  opts.title     - <title> tag / subject fallback
 * @param {string}  opts.preheader - Hidden preheader text shown in inbox preview
 * @param {string}  opts.body      - Inner HTML content
 * @param {string} [opts.footerText] - Optional footer override
 * @returns {string} Complete HTML document
 */
const wrapInLayout = ({ title, preheader, body, footerText }) => {
  const year = new Date().getFullYear();
  const footer = footerText || `&copy; ${year} ${BRAND.name}. All rights reserved.`;

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${title}</title>
  <!--[if mso]>
  <noscript><xml>
    <o:OfficeDocumentSettings>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml></noscript>
  <![endif]-->
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; height: 100% !important; }
    a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; font-size: inherit !important; font-family: inherit !important; font-weight: inherit !important; line-height: inherit !important; }
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; max-width: 100% !important; }
      .fluid { max-width: 100% !important; height: auto !important; }
      .stack-column { display: block !important; width: 100% !important; }
    }
  </style>
</head>
<body style="margin:0; padding:0; background-color:${BRAND.bgColor}; font-family:${BRAND.fontFamily};">
  <!-- Preheader (hidden inbox preview text) -->
  <div style="display:none; font-size:1px; color:${BRAND.bgColor}; line-height:1px; max-height:0; max-width:0; opacity:0; overflow:hidden;">
    ${preheader || title}
  </div>

  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color:${BRAND.bgColor};">
    <tr>
      <td style="padding: 24px 0;">

        <!-- Email container -->
        <table class="email-container" role="presentation" cellspacing="0" cellpadding="0" border="0" width="580" align="center" style="margin:auto; max-width:580px;">

          <!-- Header -->
          <tr>
            <td style="padding: 24px 0; text-align: center;">
              <span style="font-size: 24px; font-weight: 700; color: ${BRAND.color}; letter-spacing: -0.5px;">${BRAND.name}</span>
            </td>
          </tr>

          <!-- Body card -->
          <tr>
            <td style="background-color: #FFFFFF; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.08);">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr>
                  <td style="padding: 40px 32px; font-family: ${BRAND.fontFamily}; font-size: 16px; line-height: 26px; color: ${BRAND.textColor};">
                    ${body}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 0; text-align: center; font-family: ${BRAND.fontFamily}; font-size: 12px; line-height: 18px; color: ${BRAND.mutedColor};">
              ${footer}
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

/**
 * Render a primary CTA button.
 *
 * @param {string} text  - Button label
 * @param {string} href  - Target URL
 * @returns {string} HTML table-based button (Outlook-safe)
 */
const button = (text, href) => `
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 24px auto;">
    <tr>
      <td style="border-radius: 6px; background-color: ${BRAND.color};">
        <a href="${href}" target="_blank" style="display: inline-block; padding: 14px 32px; font-family: ${BRAND.fontFamily}; font-size: 16px; font-weight: 600; color: #FFFFFF; text-decoration: none; border-radius: 6px; background-color: ${BRAND.color};">
          ${text}
        </a>
      </td>
    </tr>
  </table>`;

module.exports = {
  wrapInLayout,
  button,
  BRAND,
};
