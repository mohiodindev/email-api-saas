/**
 * User Repository
 * Database queries for the users table
 */

const { query } = require('../config/database');

const findByEmail = async (email) => {
  const result = await query(
    'SELECT * FROM users WHERE email = $1',
    [email],
  );
  return result.rows[0] || null;
};

const findById = async (id) => {
  const result = await query(
    'SELECT * FROM users WHERE id = $1',
    [id],
  );
  return result.rows[0] || null;
};

const create = async ({ name, email, passwordHash, emailVerificationToken, emailVerificationExpires }) => {
  const result = await query(
    `INSERT INTO users (name, email, password_hash, email_verification_token, email_verification_expires)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, email_verified, is_active, created_at`,
    [name, email, passwordHash, emailVerificationToken, emailVerificationExpires],
  );
  return result.rows[0];
};

const verifyEmail = async (tokenHash) => {
  const result = await query(
    `UPDATE users
     SET email_verified = true,
         email_verification_token = NULL,
         email_verification_expires = NULL,
         updated_at = NOW()
     WHERE email_verification_token = $1
       AND email_verification_expires > NOW()
       AND email_verified = false
     RETURNING id, name, email, email_verified`,
    [tokenHash],
  );
  return result.rows[0] || null;
};

const setPasswordResetToken = async (email, tokenHash, expires) => {
  const result = await query(
    `UPDATE users
     SET password_reset_token = $1,
         password_reset_expires = $2,
         updated_at = NOW()
     WHERE email = $3 AND is_active = true
     RETURNING id`,
    [tokenHash, expires, email],
  );
  return result.rows[0] || null;
};

const resetPassword = async (tokenHash, newPasswordHash) => {
  const result = await query(
    `UPDATE users
     SET password_hash = $1,
         password_reset_token = NULL,
         password_reset_expires = NULL,
         updated_at = NOW()
     WHERE password_reset_token = $2
       AND password_reset_expires > NOW()
     RETURNING id, email`,
    [newPasswordHash, tokenHash],
  );
  return result.rows[0] || null;
};

const updateLastLogin = async (id) => {
  await query(
    'UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1',
    [id],
  );
};

const updatePassword = async (id, newPasswordHash) => {
  await query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
    [newPasswordHash, id],
  );
};

const findByVerificationToken = async (tokenHash) => {
  const result = await query(
    'SELECT * FROM users WHERE email_verification_token = $1',
    [tokenHash],
  );
  return result.rows[0] || null;
};

const findByResetToken = async (tokenHash) => {
  const result = await query(
    'SELECT * FROM users WHERE password_reset_token = $1 AND password_reset_expires > NOW()',
    [tokenHash],
  );
  return result.rows[0] || null;
};

module.exports = {
  findByEmail,
  findById,
  create,
  verifyEmail,
  setPasswordResetToken,
  resetPassword,
  updateLastLogin,
  updatePassword,
  findByVerificationToken,
  findByResetToken,
};
