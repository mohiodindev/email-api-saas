/**
 * Inbound Email Service
 *
 * Starts an LMTP server (RFC 2033) on a unix socket or TCP port. Postfix
 * hands incoming mail to us via `virtual_transport = lmtp:…` and we:
 *
 *   1. Parse each message with `mailparser`.
 *   2. Look up the recipient in `mailboxes` by `to_email`.
 *   3. Check per-mailbox quota (rejects 552 5.2.2 if over).
 *   4. Persist the message to `mailbox_messages` (folder = inbox).
 *   5. Emit an `email.delivered` webhook (if any outbound email_log matches
 *      the message_id — useful for SES feedback loops).
 *
 * Runs as a separate node process (`node src/lmtp.js`) to isolate failures
 * from the public HTTP API. Depends on:
 *     npm i smtp-server mailparser
 */

const { SMTPServer } = require('smtp-server');
const { simpleParser } = require('mailparser');
const mailboxRepository = require('../repositories/mailboxRepository');
const webhookDispatcher = require('./webhookDispatcher.service');
const storageService = require('./storage.service');
const logger = require('../utils/logger');

const LMTP_SOCKET_PATH = process.env.LMTP_SOCKET_PATH || '/var/run/email-api/lmtp.sock';
const LMTP_HOST = process.env.LMTP_HOST || '127.0.0.1';
const LMTP_PORT = parseInt(process.env.LMTP_PORT, 10) || 0; // 0 = unix socket only
const LMTP_MAX_SIZE = parseInt(process.env.LMTP_MAX_SIZE, 10) || 35 * 1024 * 1024; // 35 MB

// Reliability: cap the time we wait for the DB insert when storing an
// inbound message. If the race-timer wins, Postfix gets `451 4.3.0` and
// retries later per its queue schedule. The same value is pushed into
// Postgres via SET LOCAL statement_timeout so the underlying query is
// cancelled server-side (no zombie queries filling the pool).
const LMTP_DB_TIMEOUT_MS = parseInt(process.env.LMTP_DB_TIMEOUT_MS, 10) || 2000;
// Postgres error code for cancelled / timed-out statements.
const PG_QUERY_CANCELED = '57014';
const DB_TIMEOUT_SENTINEL = Symbol('LMTP_DB_TIMEOUT');

const normaliseAddress = (addr) => (addr || '').toLowerCase().trim();

/**
 * Parse raw RFC822 stream into a structured message.
 * Each attachment keeps its `content` Buffer in memory so uploadAttachments()
 * can push bytes to S3 after the mailbox_messages row is created.
 */
const parseMessage = async (stream) => {
  const parsed = await simpleParser(stream, {
    skipImageLinks: true,
    skipTextToHtml: false,
    skipTextLinks: true,
  });
  const attachments = (parsed.attachments || []).map((a) => ({
    filename: a.filename || 'attachment',
    contentType: a.contentType || 'application/octet-stream',
    size: a.size,
    cid: a.cid || null,
    contentDisposition: a.contentDisposition || null,
    // Raw bytes — stripped before DB persistence. Only kept for the S3 upload.
    content: Buffer.isBuffer(a.content) ? a.content : null,
  }));
  return {
    messageId: parsed.messageId || null,
    subject: parsed.subject || null,
    from: parsed.from?.value?.[0]?.address || null,
    to: (parsed.to?.value || []).map((a) => a.address),
    cc: (parsed.cc?.value || []).map((a) => a.address),
    replyTo: parsed.replyTo?.value?.[0]?.address || null,
    bodyText: parsed.text || null,
    bodyHtml: parsed.html || null,
    headers: parsed.headerLines?.reduce((acc, h) => {
      acc[h.key] = h.line;
      return acc;
    }, {}),
    attachments,
    date: parsed.date || new Date(),
  };
};

/**
 * Strip raw bytes from attachments before they're persisted to Postgres —
 * keep only the metadata the DB should see.
 */
const toAttachmentMetadata = (attachments) =>
  (attachments || []).map((a) => ({
    filename: a.filename,
    contentType: a.contentType,
    size: a.size || (a.content ? a.content.length : 0),
    cid: a.cid || null,
    contentDisposition: a.contentDisposition || null,
    // S3 fields populated by uploadAttachments() after the message exists.
    storage: a.storage || null, // { bucket, key, etag, size } or null
  }));

/**
 * Upload every attachment with bytes attached to S3 and return an updated
 * metadata array with { storage: { bucket, key, etag } } filled in.
 *
 * If S3 is not configured, the function is a no-op — metadata is returned
 * unchanged and we rely on the "storage-less" attachment record.
 *
 * One bad attachment does not fail the whole message; we just log and mark
 * that individual attachment as `storage: null` with a storage_error field.
 */
const uploadAttachments = async ({ mailboxId, messageId, attachments }) => {
  if (!storageService.isEnabled() || !attachments?.length) {
    return toAttachmentMetadata(attachments).map((a) => ({ ...a, content: undefined }));
  }

  const out = [];
  for (const att of attachments) {
    const base = {
      filename: att.filename,
      contentType: att.contentType,
      size: att.size || (att.content ? att.content.length : 0),
      cid: att.cid || null,
      contentDisposition: att.contentDisposition || null,
    };

    if (!att.content) {
      // mailparser didn't give us bytes — store metadata only.
      out.push({ ...base, storage: null });
      continue;
    }

    try {
      const stored = await storageService.uploadAttachment({
        mailboxId,
        messageId,
        filename: att.filename,
        contentType: att.contentType,
        content: att.content,
        metadata: { cid: att.cid || '' },
      });
      out.push({
        ...base,
        size: stored.size,
        storage: {
          provider: 's3',
          bucket: stored.bucket,
          key: stored.key,
          etag: stored.etag,
        },
      });
    } catch (err) {
      logger.error('Attachment S3 upload failed — keeping metadata only', {
        mailboxId,
        messageId,
        filename: att.filename,
        error: err.message,
      });
      out.push({
        ...base,
        storage: null,
        storage_error: err.message,
      });
    }
  }
  return out;
};

/**
 * Deliver one parsed message to one recipient mailbox.
 * Returns { ok, status, message? } where status is an SMTP-style triple
 * used to respond to the LMTP DATA.
 */
const deliverToRecipient = async (parsed, recipient, sizeBytes) => {
  const email = normaliseAddress(recipient);
  const mbx = await mailboxRepository.findByEmailWithDomain(email);

  if (!mbx) {
    return {
      ok: false,
      code: 550,
      enhanced: '5.1.1',
      text: `No such mailbox: ${email}`,
    };
  }
  if (!mbx.is_active) {
    return {
      ok: false,
      code: 550,
      enhanced: '5.2.1',
      text: `Mailbox ${email} is deactivated`,
    };
  }
  if (!mbx.is_verified) {
    return {
      ok: false,
      code: 550,
      enhanced: '5.1.1',
      text: `Domain for ${email} is not verified`,
    };
  }

  const quotaBytes = (mbx.quota_mb || 1024) * 1024 * 1024;
  if (Number(mbx.used_bytes) + sizeBytes > quotaBytes) {
    return {
      ok: false,
      code: 552,
      enhanced: '5.2.2',
      text: `Mailbox ${email} over quota`,
    };
  }

  // Step 1 — persist the message with metadata-only attachments so we have a
  // real messageId to use in the S3 key.
  //
  // The insert is bounded by LMTP_DB_TIMEOUT_MS with a two-layer defence:
  //   • Server-side: `SET LOCAL statement_timeout` inside the transaction —
  //     so Postgres actually cancels the INSERT and releases the backend.
  //   • Client-side: Promise.race with a JS timer — so we never block the
  //     LMTP socket waiting for pg to acknowledge the cancellation.
  // If either trips we hand Postfix `451 4.3.0 Temporary failure` and let
  // its retry queue take the heat.
  const attachmentMetaOnly = toAttachmentMetadata(parsed.attachments);
  const insertStart = Date.now();

  let timer;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => resolve(DB_TIMEOUT_SENTINEL), LMTP_DB_TIMEOUT_MS);
  });

  let stored;
  try {
    const race = await Promise.race([
      mailboxRepository.createMessage(
        {
          mailboxId: mbx.id,
          messageId: parsed.messageId,
          folder: 'inbox',
          status: 'received',
          subject: parsed.subject,
          bodyText: parsed.bodyText,
          bodyHtml: parsed.bodyHtml,
          fromEmail: parsed.from || 'unknown@unknown',
          toEmail: email,
          ccEmail: parsed.cc.length ? parsed.cc.join(', ') : null,
          replyTo: parsed.replyTo,
          rawHeaders: parsed.headers,
          attachments: attachmentMetaOnly,
          sizeBytes,
          receivedAt: parsed.date,
        },
        { statementTimeoutMs: LMTP_DB_TIMEOUT_MS },
      ),
      timeoutPromise,
    ]);

    if (race === DB_TIMEOUT_SENTINEL) {
      const latencyMs = Date.now() - insertStart;
      logger.warn('LMTP DB insert exceeded threshold — returning 451 to Postfix', {
        mailbox: email,
        mailboxId: mbx.id,
        latencyMs,
        thresholdMs: LMTP_DB_TIMEOUT_MS,
      });
      // The insert may still be running — pg's SET LOCAL statement_timeout
      // will cancel it soon. We must NOT await it; return immediately so the
      // LMTP socket is freed and Postfix can retry.
      return {
        ok: false,
        code: 451,
        enhanced: '4.3.0',
        text: 'Temporary failure',
      };
    }

    stored = race;
  } catch (err) {
    // Postgres cancelled the statement (57014) — same outcome: 451 + retry.
    if (err?.code === PG_QUERY_CANCELED) {
      const latencyMs = Date.now() - insertStart;
      logger.warn('LMTP DB insert cancelled by Postgres statement_timeout', {
        mailbox: email,
        mailboxId: mbx.id,
        latencyMs,
        thresholdMs: LMTP_DB_TIMEOUT_MS,
        code: err.code,
      });
      return {
        ok: false,
        code: 451,
        enhanced: '4.3.0',
        text: 'Temporary failure',
      };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  // Step 2 — push each attachment's raw bytes to S3, then update the JSONB
  // row with the storage keys. We deliberately do NOT fail the SMTP session
  // if S3 is down — the message is already in the DB and the tenant can
  // still read the body via IMAP/webmail.
  if (parsed.attachments?.length && storageService.isEnabled()) {
    try {
      const uploaded = await uploadAttachments({
        mailboxId: mbx.id,
        messageId: stored.id,
        attachments: parsed.attachments,
      });
      await mailboxRepository.updateAttachments(stored.id, mbx.id, uploaded);
      logger.info('Inbound attachments uploaded to S3', {
        mailboxId: mbx.id,
        messageId: stored.id,
        count: uploaded.filter((a) => a.storage).length,
      });
    } catch (err) {
      logger.error('Inbound attachment upload pipeline failed', {
        mailboxId: mbx.id,
        messageId: stored.id,
        error: err.message,
      });
    }
  }

  logger.info('Inbound message stored', {
    mailboxId: mbx.id,
    messageId: stored.id,
    from: parsed.from,
    to: email,
    sizeBytes,
    attachmentCount: parsed.attachments?.length || 0,
  });

  // Fire email.delivered webhook (idempotently — dispatcher will dedupe by eventId)
  webhookDispatcher.emitEvent({
    userId: mbx.user_id,
    eventType: 'email.delivered',
    payload: {
      mailboxId: mbx.id,
      messageId: stored.id,
      rfcMessageId: parsed.messageId,
      from: parsed.from,
      to: email,
      subject: parsed.subject,
      sizeBytes,
    },
  }).catch((err) =>
    logger.warn('webhook emit failed (email.delivered)', { error: err.message }),
  );

  return { ok: true, code: 250, text: `OK ${stored.id}` };
};

/**
 * Build and return an smtp-server configured for LMTP.
 */
const createLmtpServer = () => {
  const server = new SMTPServer({
    lmtp: true,
    banner: 'email-api-saas LMTP',
    size: LMTP_MAX_SIZE,
    disabledCommands: ['AUTH'], // LMTP from trusted Postfix only
    authOptional: true,
    onRcptTo(address, _session, cb) {
      // We accept everything at RCPT TO; rejection happens at DATA when we
      // have the parsed envelope and can look up the mailbox properly.
      if (!address?.address) {
        return cb(new Error('Invalid recipient'));
      }
      return cb();
    },
    async onData(stream, session, cb) {
      const chunks = [];
      let size = 0;
      stream.on('data', (c) => {
        size += c.length;
        chunks.push(c);
      });
      stream.on('end', async () => {
        const buf = Buffer.concat(chunks);
        try {
          const parsed = await parseMessage(buf);

          // LMTP returns a separate reply for EACH recipient.
          const results = [];
          for (const rcpt of session.envelope.rcptTo) {
            try {
              const result = await deliverToRecipient(parsed, rcpt.address, size);
              results.push({ address: rcpt.address, result });
            } catch (err) {
              logger.error('LMTP delivery error', {
                rcpt: rcpt.address,
                error: err.message,
                stack: err.stack,
              });
              results.push({
                address: rcpt.address,
                result: {
                  ok: false,
                  code: 451,
                  enhanced: '4.3.0',
                  text: 'Temporary internal error',
                },
              });
            }
          }

          // First failure controls the reply sent by smtp-server (LMTP).
          const firstFail = results.find((r) => !r.result.ok);
          if (firstFail) {
            const err = new Error(firstFail.result.text);
            err.responseCode = firstFail.result.code;
            if (firstFail.result.enhanced) {
              err.responseCode = firstFail.result.code;
            }
            return cb(err);
          }
          return cb(null, `Accepted ${results.length} rcpt(s)`);
        } catch (err) {
          logger.error('LMTP parse error', { error: err.message, stack: err.stack });
          const e = new Error('Message could not be parsed');
          e.responseCode = 451;
          return cb(e);
        }
      });
      stream.on('error', (err) => {
        logger.error('LMTP stream error', { error: err.message });
        const e = new Error('Stream error');
        e.responseCode = 451;
        cb(e);
      });
    },
  });

  server.on('error', (err) => {
    logger.error('LMTP server error', { error: err.message });
  });

  return server;
};

/**
 * Start listening on the configured socket (or TCP port).
 */
const start = async () => {
  const server = createLmtpServer();

  return new Promise((resolve, reject) => {
    const onListening = () => {
      const addr = server.server.address();
      logger.info('LMTP server listening', {
        address: typeof addr === 'string' ? addr : `${addr.address}:${addr.port}`,
        maxSize: LMTP_MAX_SIZE,
      });
      resolve(server);
    };

    server.on('error', reject);

    if (LMTP_PORT > 0) {
      server.listen(LMTP_PORT, LMTP_HOST, onListening);
    } else {
      // Unix socket — remove stale socket before bind
      const fs = require('fs');
      try { fs.unlinkSync(LMTP_SOCKET_PATH); } catch (_) { /* ignore */ }
      server.listen(LMTP_SOCKET_PATH, onListening);
    }
  });
};

module.exports = {
  start,
  createLmtpServer,
  parseMessage,
  deliverToRecipient,
};
