/**
 * Unsubscribe Controller
 * Handles one-click unsubscribe requests (RFC 8058 compliance).
 * Adds the recipient email to the suppression list.
 */

const emailLogRepository = require('../repositories/emailLogRepository');
const suppressionRepository = require('../repositories/suppressionRepository');
const logger = require('../utils/logger');

/**
 * GET /api/v1/unsubscribe/:emailLogId
 * Renders a simple confirmation page and processes the unsubscribe.
 *
 * POST /api/v1/unsubscribe/:emailLogId
 * One-click unsubscribe (RFC 8058 List-Unsubscribe-Post).
 */
const handleUnsubscribe = async (req, res) => {
  const { emailLogId } = req.params;

  if (!emailLogId) {
    return res.status(400).send('<html><body><h1>Invalid unsubscribe link.</h1></body></html>');
  }

  try {
    // Look up the email log to find the recipient
    const emailLog = await emailLogRepository.findById(emailLogId);

    if (!emailLog) {
      return res.status(404).send(
        '<html><body><h1>Unsubscribe</h1><p>This unsubscribe link is no longer valid.</p></body></html>',
      );
    }

    // Extract recipients (comma-separated in to_email)
    const recipients = emailLog.to_email
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    // Add each recipient to the suppression list
    for (const email of recipients) {
      await suppressionRepository.add({
        email,
        reason: 'unsubscribe',
        source: `unsubscribe:${emailLogId}`,
      });
    }

    logger.info('Unsubscribe processed', {
      emailLogId,
      recipients,
      method: req.method,
    });

    // For POST (one-click), return 200 with no content per RFC 8058
    if (req.method === 'POST') {
      return res.status(200).json({ success: true, message: 'Unsubscribed successfully.' });
    }

    // For GET, return a simple HTML confirmation page
    return res.status(200).send(`
      <html>
        <head><title>Unsubscribed</title></head>
        <body style="font-family: sans-serif; text-align: center; padding: 50px;">
          <h1>You have been unsubscribed</h1>
          <p>You will no longer receive emails from this sender.</p>
          <p style="color: #666; font-size: 14px;">
            Email: ${recipients.join(', ')}
          </p>
        </body>
      </html>
    `);
  } catch (err) {
    logger.error('Unsubscribe error', { emailLogId, error: err.message });
    return res.status(500).send(
      '<html><body><h1>Something went wrong</h1><p>Please try again later.</p></body></html>',
    );
  }
};

module.exports = { handleUnsubscribe };
