/**
 * Email Controller
 * Handles HTTP request/response for email sending and log endpoints
 */

const emailService = require('../services/emailService');
const { success, created } = require('../utils/response');

const sendEmail = async (req, res, next) => {
  try {
    const { from, to, subject, text, html } = req.body;
    const { userId, domainId, domainName, id: apiKeyId } = req.apiKey;

    const result = await emailService.sendEmail({
      userId,
      domainId,
      domainName,
      apiKeyId,
      from,
      to,
      subject,
      text,
      html,
    });

    const response = {
      message: 'Email sent successfully.',
      emailLog: {
        id: result.emailLog.id,
        status: result.emailLog.status,
        messageId: result.messageId,
      },
    };

    // Include preview URL in development mode (Ethereal)
    if (result.previewUrl) {
      response.previewUrl = result.previewUrl;
    }

    return created(res, response);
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
  getEmailLog,
  listEmailLogs,
};
