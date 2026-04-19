/**
 * Domain Repository
 * Database queries for the domains table
 */

const { query } = require('../config/database');

const findByUserIdAndDomain = async (userId, domainName) => {
  const result = await query(
    'SELECT * FROM domains WHERE user_id = $1 AND domain_name = $2',
    [userId, domainName],
  );
  return result.rows[0] || null;
};

const findById = async (id) => {
  const result = await query(
    'SELECT * FROM domains WHERE id = $1',
    [id],
  );
  return result.rows[0] || null;
};

const findByIdAndUserId = async (id, userId) => {
  const result = await query(
    'SELECT * FROM domains WHERE id = $1 AND user_id = $2',
    [id, userId],
  );
  return result.rows[0] || null;
};

const findAllByUserId = async (userId) => {
  const result = await query(
    `SELECT id, domain_name, verification_status, is_verified, verified_at,
            spf_status, dkim_status, dmarc_status, is_active, created_at, updated_at
     FROM domains
     WHERE user_id = $1 AND is_active = true
     ORDER BY created_at DESC`,
    [userId],
  );
  return result.rows;
};

const create = async ({ userId, domainName, verificationToken, spfRecord, dkimRecord, dkimSelector, dkimPrivateKey, dmarcRecord }) => {
  const result = await query(
    `INSERT INTO domains (user_id, domain_name, verification_token, spf_record, dkim_record, dkim_selector, dkim_private_key, dmarc_record)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, domain_name, verification_status, is_verified, spf_record, spf_status,
               dkim_record, dkim_selector, dkim_status, dmarc_record, dmarc_status, created_at`,
    [userId, domainName, verificationToken, spfRecord, dkimRecord, dkimSelector, dkimPrivateKey, dmarcRecord],
  );
  return result.rows[0];
};

const countByUserId = async (userId) => {
  const result = await query(
    'SELECT COUNT(*) as count FROM domains WHERE user_id = $1 AND is_active = true',
    [userId],
  );
  return parseInt(result.rows[0].count, 10);
};

const verify = async (id) => {
  const result = await query(
    `UPDATE domains
     SET is_verified = true,
         verification_status = 'verified',
         verified_at = NOW(),
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, domain_name, verification_status, is_verified, verified_at`,
    [id],
  );
  return result.rows[0] || null;
};

const updateDnsStatus = async (id, { spfStatus, dkimStatus, dmarcStatus }) => {
  const result = await query(
    `UPDATE domains
     SET spf_status = $1,
         dkim_status = $2,
         dmarc_status = $3,
         last_checked_at = NOW(),
         updated_at = NOW()
     WHERE id = $4
     RETURNING id, domain_name, spf_status, dkim_status, dmarc_status, last_checked_at`,
    [spfStatus, dkimStatus, dmarcStatus, id],
  );
  return result.rows[0] || null;
};

/**
 * Return every verified + active domain row. Used by the daily DNS-check
 * job to find candidates for re-verification.
 */
const findAllVerifiedActive = async () => {
  const result = await query(
    `SELECT id, user_id, domain_name, verification_token, is_verified, is_active,
            spf_record, spf_status, dkim_record, dkim_selector, dkim_status,
            dmarc_record, dmarc_status, last_checked_at, verified_at
     FROM domains
     WHERE is_verified = true AND is_active = true
     ORDER BY last_checked_at ASC NULLS FIRST`,
  );
  return result.rows;
};

/**
 * Revoke an active domain's verification. Called by the scheduled DNS check
 * when DKIM (or all three records) no longer resolve correctly. Setting
 * `is_verified = false` suspends mailbox-identity sends immediately
 * (emailService.resolveIdentity checks this). We also flip `verification_status`
 * to 'failed' and record the latest DNS statuses so the admin UI reflects why.
 */
const revokeVerification = async (id, { spfStatus, dkimStatus, dmarcStatus }) => {
  const result = await query(
    `UPDATE domains
     SET is_verified        = false,
         verification_status = 'failed',
         spf_status          = $1,
         dkim_status         = $2,
         dmarc_status        = $3,
         last_checked_at     = NOW(),
         updated_at          = NOW()
     WHERE id = $4
     RETURNING id, user_id, domain_name, is_verified, verification_status,
               spf_status, dkim_status, dmarc_status, last_checked_at`,
    [spfStatus, dkimStatus, dmarcStatus, id],
  );
  return result.rows[0] || null;
};

const deactivate = async (id, userId) => {
  const result = await query(
    `UPDATE domains
     SET is_active = false,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id, domain_name, is_active`,
    [id, userId],
  );
  return result.rows[0] || null;
};

const getDomainWithVerificationToken = async (id, userId) => {
  const result = await query(
    `SELECT id, domain_name, verification_token, verification_status, is_verified,
            spf_record, spf_status, dkim_record, dkim_selector, dkim_status,
            dmarc_record, dmarc_status, is_active, last_checked_at, created_at
     FROM domains
     WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  return result.rows[0] || null;
};

module.exports = {
  findByUserIdAndDomain,
  findById,
  findByIdAndUserId,
  findAllByUserId,
  create,
  countByUserId,
  verify,
  updateDnsStatus,
  revokeVerification,
  findAllVerifiedActive,
  deactivate,
  getDomainWithVerificationToken,
};
