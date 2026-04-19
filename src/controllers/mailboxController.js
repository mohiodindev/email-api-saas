/**
 * Mailbox Controller (tenant-facing)
 */

const mailboxService = require('../services/mailboxService');
const mailboxRepository = require('../repositories/mailboxRepository');
const storageService = require('../services/storage.service');
const { success, created, noContent } = require('../utils/response');
const { AppError } = require('../middleware/errorHandler');

const createMailbox = async (req, res, next) => {
  try {
    const mailbox = await mailboxService.createMailbox({
      userId: req.user.id,
      domainId: req.body.domainId,
      localPart: req.body.localPart,
      password: req.body.password,
      displayName: req.body.displayName,
      quotaMb: req.body.quotaMb,
    });
    return created(res, {
      message: 'Mailbox created.',
      mailbox,
    });
  } catch (err) { next(err); }
};

const listMailboxes = async (req, res, next) => {
  try {
    const mailboxes = await mailboxService.listMailboxes(req.user.id);
    return success(res, { mailboxes });
  } catch (err) { next(err); }
};

const getMailbox = async (req, res, next) => {
  try {
    const mailbox = await mailboxService.getMailbox(req.user.id, req.params.id);
    return success(res, { mailbox });
  } catch (err) { next(err); }
};

const updatePassword = async (req, res, next) => {
  try {
    const mailbox = await mailboxService.updatePassword(req.user.id, req.params.id, req.body.password);
    return success(res, { mailbox });
  } catch (err) { next(err); }
};

const setActive = async (req, res, next) => {
  try {
    const mailbox = await mailboxService.setActive(req.user.id, req.params.id, !!req.body.isActive);
    return success(res, { mailbox });
  } catch (err) { next(err); }
};

const updateLimits = async (req, res, next) => {
  try {
    const mailbox = await mailboxService.updateLimits(req.user.id, req.params.id, {
      dailySendLimit: req.body.dailySendLimit,
      monthlySendLimit: req.body.monthlySendLimit,
    });
    return success(res, { mailbox });
  } catch (err) { next(err); }
};

const getUsage = async (req, res, next) => {
  try {
    const usage = await mailboxService.getUsage(req.user.id, req.params.id);
    return success(res, { usage });
  } catch (err) { next(err); }
};

const deleteMailbox = async (req, res, next) => {
  try {
    await mailboxService.deleteMailbox(req.user.id, req.params.id);
    return noContent(res);
  } catch (err) { next(err); }
};

/* ── Messages (webmail) ───────────────────────────────────── */

const assertOwns = async (userId, mailboxId) => {
  const mbx = await mailboxRepository.findById(mailboxId);
  if (!mbx || mbx.user_id !== userId) {
    throw new AppError('Mailbox not found.', 404, 'MAILBOX_NOT_FOUND');
  }
  return mbx;
};

const listMessages = async (req, res, next) => {
  try {
    await assertOwns(req.user.id, req.params.id);
    const { folder, limit, offset, search } = req.query;
    const result = await mailboxRepository.listMessages(req.params.id, {
      folder: folder || 'inbox',
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      search,
    });
    return success(res, { messages: result.messages }, 200, {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  } catch (err) { next(err); }
};

const getMessage = async (req, res, next) => {
  try {
    await assertOwns(req.user.id, req.params.id);
    const message = await mailboxRepository.getMessage(req.params.messageId, req.params.id);
    if (!message) {throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');}
    // Mark read on fetch (idempotent)
    if (!message.is_read) {
      await mailboxRepository.markRead(message.id, req.params.id, true);
      message.is_read = true;
    }
    return success(res, { message });
  } catch (err) { next(err); }
};

const moveMessage = async (req, res, next) => {
  try {
    await assertOwns(req.user.id, req.params.id);
    const message = await mailboxRepository.moveToFolder(req.params.messageId, req.params.id, req.body.folder);
    if (!message) {throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');}
    return success(res, { message });
  } catch (err) { next(err); }
};

const deleteMessage = async (req, res, next) => {
  try {
    await assertOwns(req.user.id, req.params.id);

    // Fetch the message first so we can clean up its S3 attachments after
    // the DB row is removed. Best-effort — we don't block deletion on S3.
    const msg = await mailboxRepository.getMessage(req.params.messageId, req.params.id);
    if (!msg) {throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');}

    const removed = await mailboxRepository.deleteMessage(req.params.messageId, req.params.id);
    if (!removed) {throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');}

    const s3Keys = (msg.attachments || [])
      .map((a) => a.storage)
      .filter((s) => s && s.key);
    if (s3Keys.length) {
      storageService
        .deleteObjects(s3Keys)
        .catch(() => {}); // logged inside the service
    }

    return noContent(res);
  } catch (err) { next(err); }
};

/**
 * Return a short-lived pre-signed S3 URL for one attachment.
 *
 * Route: GET /api/v1/mailboxes/:id/messages/:messageId/attachments/:index/download
 *
 * `:index` is the attachment's index in the message's JSONB `attachments`
 * array. The response is JSON rather than a 302 so SPA clients can open the
 * URL in a new tab; a `?redirect=1` query flag switches to an HTTP 302 for
 * direct-click flows from plain anchors.
 */
const downloadAttachment = async (req, res, next) => {
  try {
    await assertOwns(req.user.id, req.params.id);

    if (!storageService.isEnabled()) {
      throw new AppError(
        'Attachment storage is not configured on this server.',
        503,
        'STORAGE_NOT_CONFIGURED',
      );
    }

    const message = await mailboxRepository.getMessage(req.params.messageId, req.params.id);
    if (!message) {throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');}

    const idx = parseInt(req.params.index, 10);
    const atts = Array.isArray(message.attachments) ? message.attachments : [];
    if (Number.isNaN(idx) || idx < 0 || idx >= atts.length) {
      throw new AppError('Attachment not found.', 404, 'ATTACHMENT_NOT_FOUND');
    }
    const att = atts[idx];
    if (!att?.storage?.key) {
      throw new AppError(
        'Attachment was not persisted to object storage (metadata-only).',
        410,
        'ATTACHMENT_BYTES_UNAVAILABLE',
      );
    }

    const signed = await storageService.getSignedDownloadUrl({
      bucket: att.storage.bucket,
      key: att.storage.key,
      filename: att.filename,
      contentType: att.contentType,
    });

    if (req.query.redirect === '1') {
      return res.redirect(302, signed.url);
    }

    return success(res, {
      attachment: {
        index: idx,
        filename: att.filename,
        contentType: att.contentType,
        size: att.size,
      },
      download: signed,
    });
  } catch (err) { next(err); }
};

module.exports = {
  createMailbox,
  listMailboxes,
  getMailbox,
  updatePassword,
  updateLimits,
  getUsage,
  setActive,
  deleteMailbox,
  listMessages,
  getMessage,
  moveMessage,
  deleteMessage,
  downloadAttachment,
};
