/**
 * Email Controller
 * Handles HTTP request/response for email sending and log endpoints
 */

const emailService = require('../services/emailService');
const { success, created } = require('../utils/response');

const sendEmail = async (req, res, next) => {
  try {
    const { from, to, subject, text, html, mailboxId, attachments } = req.body;
    const { userId, domainId, domainName, id: apiKeyId } = req.apiKey;

    const result = await emailService.sendEmail({
      userId,
      domainId,
      domainName,
      apiKeyId,
      mailboxId: mailboxId || null,
      from,
      to,
      subject,
      text,
      html,
      attachments: attachments || null,
    });

    return created(res, {
      message: 'Email queued for delivery.',
      emailLog: {
        id: result.emailLog.id,
        status: result.emailLog.status,
      },
      jobId: result.jobId,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Send from a mailbox identity (JWT-authenticated, not API-key).
 * Route: POST /api/v1/mailboxes/:id/send
 */
const sendFromMailbox = async (req, res, next) => {
  try {
    const { to, subject, text, html, attachments } = req.body;
    const mailboxId = req.params.id;

    const result = await emailService.sendEmail({
      userId: req.user.id,
      mailboxId,
      from: req.body.from, // validated to equal mailbox email inside service
      to,
      subject,
      text,
      html,
      attachments: attachments || null,
    });

    return created(res, {
      message: 'Email queued for delivery via mailbox identity.',
      emailLog: {
        id: result.emailLog.id,
        status: result.emailLog.status,
      },
      jobId: result.jobId,
    });
  } catch (err) {
    next(err);
  }
};

const getEmailLog = async (req, res, next) => {
  try {
    const log = await emailService.getEmailLog(req.apiKey.userId, req.params.logId);

    return success(res, { emailLog: log });
  } catch (err) {
    next(err);
  }
};

const listEmailLogs = async (req, res, next) => {
  try {
    const { limit, offset, status, domainId } = req.query;

    const result = await emailService.listEmailLogs(req.apiKey.userId, {
      limit: limit || 50,
      offset: offset || 0,
      status,
      domainId,
    });

    return success(res, {
      emailLogs: result.logs,
    }, 200, {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  sendEmail,
  sendFromMailbox,
  getEmailLog,
  listEmailLogs,
};
