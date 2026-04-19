/**
 * Organization Repository
 *
 * Data access for organizations, org_members, org_invitations tables.
 */

const { query, getClient } = require('../config/database');

// ── Organizations ────────────────────────────────────────────

const createOrg = async ({ name, slug, ownerId, metadata = {} }) => {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const orgResult = await client.query(
      `INSERT INTO organizations (name, slug, owner_id, metadata)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING *`,
      [name, slug, ownerId, JSON.stringify(metadata)],
    );
    const org = orgResult.rows[0];

    // Auto-add owner as member with 'owner' role
    await client.query(
      `INSERT INTO org_members (org_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [org.id, ownerId],
    );

    await client.query('COMMIT');
    return org;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const findOrgById = async (id) => {
  const result = await query('SELECT * FROM organizations WHERE id = $1', [id]);
  return result.rows[0] || null;
};

const findOrgBySlug = async (slug) => {
  const result = await query('SELECT * FROM organizations WHERE slug = $1', [slug]);
  return result.rows[0] || null;
};

const listOrgsForUser = async (userId) => {
  const result = await query(
    `SELECT o.*, m.role AS member_role
     FROM organizations o
     JOIN org_members m ON m.org_id = o.id
     WHERE m.user_id = $1 AND o.is_active = true
     ORDER BY o.created_at DESC`,
    [userId],
  );
  return result.rows;
};

const updateOrg = async (id, fields) => {
  const sets = [];
  const values = [];
  let idx = 1;

  if (fields.name !== undefined) { sets.push(`name = $${idx++}`); values.push(fields.name); }
  if (fields.slug !== undefined) { sets.push(`slug = $${idx++}`); values.push(fields.slug); }
  if (fields.is_active !== undefined) { sets.push(`is_active = $${idx++}`); values.push(fields.is_active); }
  if (fields.metadata !== undefined) { sets.push(`metadata = $${idx++}::jsonb`); values.push(JSON.stringify(fields.metadata)); }

  if (sets.length === 0) {return findOrgById(id);}

  sets.push('updated_at = NOW()');
  values.push(id);

  const result = await query(
    `UPDATE organizations SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return result.rows[0] || null;
};

const deleteOrg = async (id) => {
  const result = await query('DELETE FROM organizations WHERE id = $1 RETURNING id', [id]);
  return result.rowCount > 0;
};

// ── Members ──────────────────────────────────────────────────

const addMember = async ({ orgId, userId, role = 'viewer' }) => {
  const result = await query(
    `INSERT INTO org_members (org_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (org_id, user_id) DO UPDATE SET role = $3
     RETURNING *`,
    [orgId, userId, role],
  );
  return result.rows[0];
};

const getMember = async (orgId, userId) => {
  const result = await query(
    `SELECT m.*, u.name AS user_name, u.email AS user_email
     FROM org_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.org_id = $1 AND m.user_id = $2`,
    [orgId, userId],
  );
  return result.rows[0] || null;
};

const listMembers = async (orgId) => {
  const result = await query(
    `SELECT m.id, m.user_id, m.role, m.joined_at,
            u.name AS user_name, u.email AS user_email
     FROM org_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.org_id = $1
     ORDER BY m.joined_at ASC`,
    [orgId],
  );
  return result.rows;
};

const updateMemberRole = async (orgId, userId, role) => {
  const result = await query(
    `UPDATE org_members SET role = $3
     WHERE org_id = $1 AND user_id = $2
     RETURNING *`,
    [orgId, userId, role],
  );
  return result.rows[0] || null;
};

const removeMember = async (orgId, userId) => {
  const result = await query(
    'DELETE FROM org_members WHERE org_id = $1 AND user_id = $2 RETURNING id',
    [orgId, userId],
  );
  return result.rowCount > 0;
};

// ── Invitations ──────────────────────────────────────────────

const createInvitation = async ({ orgId, email, role, token, invitedBy, expiresAt }) => {
  const result = await query(
    `INSERT INTO org_invitations (org_id, email, role, token, invited_by, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [orgId, email, role, token, invitedBy, expiresAt],
  );
  return result.rows[0];
};

const findInvitationByToken = async (token) => {
  const result = await query(
    `SELECT i.*, o.name AS org_name
     FROM org_invitations i
     JOIN organizations o ON o.id = i.org_id
     WHERE i.token = $1 AND i.accepted_at IS NULL AND i.expires_at > NOW()`,
    [token],
  );
  return result.rows[0] || null;
};

const listPendingInvitations = async (orgId) => {
  const result = await query(
    `SELECT * FROM org_invitations
     WHERE org_id = $1 AND accepted_at IS NULL AND expires_at > NOW()
     ORDER BY created_at DESC`,
    [orgId],
  );
  return result.rows;
};

const acceptInvitation = async (id) => {
  const result = await query(
    `UPDATE org_invitations SET accepted_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id],
  );
  return result.rows[0] || null;
};

const deleteInvitation = async (id, orgId) => {
  const result = await query(
    'DELETE FROM org_invitations WHERE id = $1 AND org_id = $2 RETURNING id',
    [id, orgId],
  );
  return result.rowCount > 0;
};

module.exports = {
  createOrg,
  findOrgById,
  findOrgBySlug,
  listOrgsForUser,
  updateOrg,
  deleteOrg,
  addMember,
  getMember,
  listMembers,
  updateMemberRole,
  removeMember,
  createInvitation,
  findInvitationByToken,
  listPendingInvitations,
  acceptInvitation,
  deleteInvitation,
};
