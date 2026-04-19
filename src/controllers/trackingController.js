/**
 * Tracking Controller
 * Public endpoints served without authentication — they are hit directly by
 * mail clients and recipient browsers.
 *
 *   GET /api/v1/t/open/:emailLogId.gif   1x1 transparent GIF pixel
 *   GET /api/v1/t/click/:slug            302 to the real destination URL
 */

const emailLogRepository = require('../repositories/emailLogRepository');
const trackingRepository = require('../repositories/trackingRepository');
const trackingService = require('../services/tracking.service');
const { UUID_REGEX } = require('../validators/common');
const logger = require('../utils/logger');

// 1x1 transparent GIF (43 bytes)
const PIXEL_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64',
);

const sendPixel = (res) => {
  res.set({
    'Content-Type': 'image/gif',
    'Content-Length': PIXEL_GIF.length,
    'Cache-Control': 'private, no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
  });
  res.status(200).send(PIXEL_GIF);
};

const openPixel = async (req, res) => {
  const emailLogIdRaw = (req.params.emailLogId || '').replace(/\.gif$/i, '');

  // Always respond with the pixel — even on invalid id — to avoid tipping off
  // the client about tracking state.
  if (!UUID_REGEX.test(emailLogIdRaw)) {
    return sendPixel(res);
  }

  try {
    const log = await emailLogRepository.findById(emailLogIdRaw);
    if (log) {
      await trackingService.recordOpen({
        emailLogId: emailLogIdRaw,
        emailLog: log,
        ip: req.ip,
        userAgent: req.headers['user-agent'] || null,
        referer: req.headers.referer || req.headers.referrer || null,
      });
    }
  } catch (err) {
    logger.warn('Open tracking record failed', {
      emailLogId: emailLogIdRaw,
      error: err.message,
    });
  }

  return sendPixel(res);
};

const clickRedirect = async (req, res) => {
  const { slug } = req.params;
  const fallback = process.env.TRACKING_CLICK_FALLBACK || '/';

  if (!slug || slug.length < 4 || slug.length > 64) {
    return res.redirect(302, fallback);
  }

  try {
    const result = await trackingService.resolveAndRecordClick({
      slug,
      ip: req.ip,
      userAgent: req.headers['user-agent'] || null,
      referer: req.headers.referer || req.headers.referrer || null,
    });
    if (!result) {
      return res.redirect(302, fallback);
    }
    return res.redirect(302, result.url);
  } catch (err) {
    logger.warn('Click tracking redirect failed', { slug, error: err.message });
    return res.redirect(302, fallback);
  }
};

/**
 * Authenticated endpoint — list events for one email log (for analytics UI).
 */
const listEventsForLog = async (req, res, next) => {
  try {
    const { logId } = req.params;
    const { limit, offset } = req.query;
    // Ownership check via email_logs
    const log = await emailLogRepository.findByIdAndUserId(logId, req.apiKey.userId);
    if (!log) {
      return res.status(404).json({ success: false, error: { code: 'EMAIL_LOG_NOT_FOUND', message: 'Email log not found.' } });
    }
    const events = await trackingRepository.listEventsForLog(logId, req.apiKey.userId, {
      limit: limit ? parseInt(limit, 10) : 100,
      offset: offset ? parseInt(offset, 10) : 0,
    });
    return res.json({ success: true, data: { events } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  openPixel,
  clickRedirect,
  listEventsForLog,
};
