/**
 * Encryption utilities for sensitive data at rest (e.g. DKIM private keys).
 * Uses AES-256-GCM with random IV per encryption.
 */

const crypto = require('crypto');
const config = require('../config');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;

/**
 * Derive a 32-byte key from the config encryption key using SHA-256.
 */
const getKey = () => {
  const raw = config.dkim.encryptionKey;
  if (!raw) {
    return null;
  }
  return crypto.createHash('sha256').update(raw).digest();
};

/**
 * Encrypt plaintext. Returns base64-encoded string: iv:authTag:ciphertext
 * Returns null if no encryption key is configured (passthrough mode).
 */
const encrypt = (plaintext) => {
  const key = getKey();
  if (!key) {
    return null; // No encryption key configured — store as-is
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  const authTag = cipher.getAuthTag();

  // Format: iv:authTag:ciphertext (all base64)
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted}`;
};

/**
 * Decrypt a string produced by encrypt().
 * If the string doesn't look encrypted (no colons), returns it as-is (backward compat).
 */
const decrypt = (encryptedStr) => {
  if (!encryptedStr) {
    return null;
  }

  const key = getKey();
  if (!key) {
    return encryptedStr; // No encryption key — return as-is
  }

  // Backward compatibility: if it doesn't look encrypted, return as-is
  const parts = encryptedStr.split(':');
  if (parts.length !== 3) {
    return encryptedStr;
  }

  const [ivB64, authTagB64, ciphertext] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
};

module.exports = { encrypt, decrypt };
