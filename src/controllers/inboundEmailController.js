/**
 * Inbound Email Controller
 *
 * HTTP endpoints for inbound email processing (complements the LMTP service):
 *   POST /api/v1/inbound/parse         Parse a raw email (RFC822) and return structured data
 *   POST /api/v1/inbound/webhook       Receive inbound email from provider webhooks
 *                                       (SendGrid Inbound Parse, Mailgun Routes, etc.)
 */

const { simpleParser } = require('mailparser');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

/**
 * Parse a raw RFC822 email body and return structured data.
 * Expects: { raw: "<base64 or utf8 email>" } or multipart form with 'email' file.
 */
const parseEmail = async (req, res, next) => {
  try {
    let emailBuffer;

    if (req.file) {
      // Multipart upload — file field named 'email'
      emailBuffer = req.file.buffer;
    } else if (req.body.raw) {
      // JSON body with base64-encoded email
      emailBuffer = Buffer.from(req.body.raw, 'base64');
    } else if (req.body.email) {
      // Plain text email in body
      emailBuffer = Buffer.from(req.body.email, 'utf8');
    } else {
      throw new AppError(
        'Provide raw email as base64 in "raw" field, utf8 in "email" field, or as file upload.',
        400,
        'VALIDATION_ERROR',
      );
    }

    const parsed = await simpleParser(emailBuffer, {
      skipImageLinks: true,
      skipTextToHtml: false,
      skipTextLinks: true,
    });

    const result = {
      messageId: parsed.messageId || null,
      subject: parsed.subject || null,
      from: parsed.from?.value || [],
      to: parsed.to?.value || [],
      cc: parsed.cc?.value || [],
      bcc: parsed.bcc?.value || [],
      replyTo: parsed.replyTo?.value || [],
      date: parsed.date || null,
      text: parsed.text || null,
      html: parsed.html || null,
      headers: {},
      attachments: (parsed.attachments || []).map((a) => ({
        filename: a.filename || 'attachment',
        contentType: a.contentType || 'application/octet-stream',
        size: a.size,
        cid: a.cid || null,
        contentDisposition: a.contentDisposition || null,
        // Don't include raw content in response — just metadata
      })),
    };

    // Extract selected headers
    if (parsed.headerLines) {
      for (const h of parsed.headerLines) {
        result.headers[h.key] = h.line;
      }
    }

    res.json({ success: true, data: result });
  } catch (err) {
    if (err instanceof AppError) {return next(err);}
    logger.error('Email parse failed', { error: err.message });
    next(new AppError('Failed to parse email.', 422, 'PARSE_ERROR'));
  }
};

/**
 * Receive inbound email from provider webhooks (SendGrid Inbound Parse, Mailgun, etc.)
 *
 * SendGrid sends multipart/form-data with fields:
 *   - to, from, subject, text, html, envelope, headers, attachments
 * Mailgun sends similar structure.
 *
 * This endpoint normalizes and returns the parsed data + stores it if a matching
 * mailbox exists.
 */
const handleProviderWebhook = async (req, res, next) => {
  try {
    const {
      to, from, subject, text, html, envelope, headers,
      sender_ip, SPF, dkim, spam_score,
    } = req.body;

    if (!to && !from) {
      throw new AppError('Missing required fields: to, from.', 400, 'VALIDATION_ERROR');
    }

    const parsed = {
      to: to || null,
      from: from || null,
      subject: subject || null,
      text: text || null,
      html: html || null,
      envelope: envelope ? (typeof envelope === 'string' ? JSON.parse(envelope) : envelope) : null,
      headers: headers || null,
      senderIp: sender_ip || null,
      spf: SPF || null,
      dkim: dkim || null,
      spamScore: spam_score ? parseFloat(spam_score) : null,
      attachmentCount: req.files ? req.files.length : 0,
      receivedAt: new Date().toISOString(),
    };

    logger.info('Inbound email received via webhook', {
      from: parsed.from,
      to: parsed.to,
      subject: parsed.subject,
      attachments: parsed.attachmentCount,
    });

    // TODO: If matching mailbox exists, store the message via mailboxRepository.
    // For now, we return the parsed data and emit a webhook event.

    res.json({
      success: true,
      data: parsed,
      message: 'Inbound email received and parsed.',
    });
  } catch (err) {
    if (err instanceof AppError) {return next(err);}
    logger.error('Inbound webhook processing failed', { error: err.message });
    next(new AppError('Failed to process inbound email.', 500, 'PROCESSING_ERROR'));
  }
};

module.exports = {
  parseEmail,
  handleProviderWebhook,
};
