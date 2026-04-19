/**
 * Storage Service (S3 / S3-compatible)
 *
 * Central wrapper around the AWS SDK v3 for any object storage needs.
 * Currently used by:
 *   - inboundEmail.service.js    Uploads inbound-mail attachment bytes.
 *   - mailboxController.js       Issues pre-signed download URLs.
 *
 * The bucket is **not** per-tenant — we prefix keys with the mailbox id so
 * a single bucket holds attachments for every tenant. A future migration to
 * per-tenant buckets only requires changing `buildAttachmentKey()`.
 *
 * Config (src/config.s3):
 *   bucket, region, endpoint, forcePathStyle, accessKeyId, secretAccessKey,
 *   prefix, signedUrlTtlSeconds, maxAttachmentBytes
 *
 * Enabled?  `isEnabled()` returns true only if a bucket is configured.
 * Callers should guard S3 operations behind this so the system still works
 * without object storage (metadata-only mode).
 *
 * Deps: `npm i @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`
 */

const crypto = require('crypto');
const path = require('path');
const config = require('../config');
const logger = require('../utils/logger');

// Lazy-load the SDK so the app still boots without the package installed
// when S3 is not configured.
let _S3Client = null;
let _commands = null;
let _presigner = null;

const loadSdk = () => {
  if (_S3Client) return;
  // eslint-disable-next-line global-require
  const s3 = require('@aws-sdk/client-s3');
  // eslint-disable-next-line global-require
  const signer = require('@aws-sdk/s3-request-presigner');
  _S3Client = s3.S3Client;
  _commands = {
    PutObjectCommand: s3.PutObjectCommand,
    GetObjectCommand: s3.GetObjectCommand,
    DeleteObjectCommand: s3.DeleteObjectCommand,
    DeleteObjectsCommand: s3.DeleteObjectsCommand,
    HeadObjectCommand: s3.HeadObjectCommand,
  };
  _presigner = signer;
};

let _client = null;
const getClient = () => {
  if (_client) return _client;
  loadSdk();

  const { region, endpoint, forcePathStyle, accessKeyId, secretAccessKey } = config.s3;

  const opts = {
    region,
    forcePathStyle: forcePathStyle || !!endpoint,
  };
  if (endpoint) opts.endpoint = endpoint;
  if (accessKeyId && secretAccessKey) {
    opts.credentials = { accessKeyId, secretAccessKey };
  }
  _client = new _S3Client(opts);
  return _client;
};

const isEnabled = () => !!config.s3.bucket;

// ─── Key helpers ──────────────────────────────────────────────

const sanitizeFilename = (name) => {
  if (!name) return 'attachment';
  // Keep only safe chars; limit to 128.
  return String(name)
    .replace(/[^\w.\-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 128) || 'attachment';
};

/**
 * Build a stable object key for an inbound attachment:
 *   <prefix>mailbox/<mailboxId>/<messageId>/<uuid>-<filename>
 *
 * The <uuid> guarantees uniqueness in case a single message has two
 * attachments with the same filename (mailparser allows it).
 */
const buildAttachmentKey = ({ mailboxId, messageId, filename }) => {
  const prefix = config.s3.prefix || '';
  const cleanName = sanitizeFilename(filename);
  const rand = crypto.randomBytes(8).toString('hex');
  const ext = path.extname(cleanName);
  const base = path.basename(cleanName, ext);
  return `${prefix}mailbox/${mailboxId}/${messageId}/${rand}-${base}${ext}`;
};

// ─── Public API ───────────────────────────────────────────────

/**
 * Upload one attachment and return { bucket, key, size, etag }.
 *
 * Throws if:
 *   - S3 is not configured (caller should guard with isEnabled()).
 *   - The buffer exceeds config.s3.maxAttachmentBytes.
 *
 * `content` must be a Buffer (mailparser gives us one per attachment).
 */
const uploadAttachment = async ({
  mailboxId,
  messageId,
  filename,
  contentType,
  content,
  metadata = {},
}) => {
  if (!isEnabled()) {
    throw new Error('S3 not configured (set S3_BUCKET)');
  }
  if (!Buffer.isBuffer(content)) {
    throw new Error('uploadAttachment: content must be a Buffer');
  }
  if (content.length > config.s3.maxAttachmentBytes) {
    throw new Error(
      `Attachment ${filename} exceeds ${config.s3.maxAttachmentBytes} bytes`,
    );
  }

  loadSdk();
  const key = buildAttachmentKey({ mailboxId, messageId, filename });
  const cmd = new _commands.PutObjectCommand({
    Bucket: config.s3.bucket,
    Key: key,
    Body: content,
    ContentType: contentType || 'application/octet-stream',
    ContentDisposition: `attachment; filename="${sanitizeFilename(filename)}"`,
    Metadata: {
      'mailbox-id': String(mailboxId),
      'message-id': String(messageId),
      ...metadata,
    },
  });

  const result = await getClient().send(cmd);
  const etag = (result?.ETag || '').replace(/"/g, '') || null;

  logger.info('Attachment uploaded to S3', {
    mailboxId,
    messageId,
    filename,
    key,
    size: content.length,
  });

  return {
    bucket: config.s3.bucket,
    key,
    size: content.length,
    etag,
  };
};

/**
 * Generate a pre-signed GET URL with the configured TTL.
 * Returns { url, expiresAt, expiresInSeconds }.
 */
const getSignedDownloadUrl = async ({ bucket, key, filename, contentType }) => {
  if (!isEnabled()) {
    throw new Error('S3 not configured (set S3_BUCKET)');
  }
  loadSdk();

  const cmd = new _commands.GetObjectCommand({
    Bucket: bucket || config.s3.bucket,
    Key: key,
    // Force browser download with the original filename even if the object
    // was stored with a mangled key.
    ...(filename
      ? {
          ResponseContentDisposition: `attachment; filename="${sanitizeFilename(filename)}"`,
        }
      : {}),
    ...(contentType ? { ResponseContentType: contentType } : {}),
  });

  const ttl = config.s3.signedUrlTtlSeconds;
  const url = await _presigner.getSignedUrl(getClient(), cmd, {
    expiresIn: ttl,
  });

  return {
    url,
    expiresInSeconds: ttl,
    expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
  };
};

/**
 * Delete one object. Safe to call with an unknown key (S3 returns 204).
 */
const deleteObject = async ({ bucket, key }) => {
  if (!isEnabled()) return false;
  loadSdk();
  try {
    await getClient().send(
      new _commands.DeleteObjectCommand({
        Bucket: bucket || config.s3.bucket,
        Key: key,
      }),
    );
    return true;
  } catch (err) {
    logger.warn('S3 delete failed (non-fatal)', { bucket, key, error: err.message });
    return false;
  }
};

/**
 * Batch delete up to 1000 objects at once. Used when a mailbox_messages row
 * is removed and all its attachment blobs should go with it.
 */
const deleteObjects = async (objects = []) => {
  if (!isEnabled() || objects.length === 0) return 0;
  loadSdk();

  // S3 DeleteObjects max is 1000 per call — chunk just in case.
  const chunks = [];
  for (let i = 0; i < objects.length; i += 1000) {
    chunks.push(objects.slice(i, i + 1000));
  }

  let deleted = 0;
  for (const chunk of chunks) {
    try {
      const cmd = new _commands.DeleteObjectsCommand({
        Bucket: config.s3.bucket,
        Delete: {
          Objects: chunk.map((o) => ({ Key: o.key })),
          Quiet: true,
        },
      });
      await getClient().send(cmd);
      deleted += chunk.length;
    } catch (err) {
      logger.warn('S3 batch delete failed (non-fatal)', {
        count: chunk.length,
        error: err.message,
      });
    }
  }
  return deleted;
};

module.exports = {
  isEnabled,
  uploadAttachment,
  getSignedDownloadUrl,
  deleteObject,
  deleteObjects,
  buildAttachmentKey,
  sanitizeFilename,
};
