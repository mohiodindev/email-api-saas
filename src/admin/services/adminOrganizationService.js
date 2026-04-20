/**
 * Admin Organization Service
 * View/manage organizations, members, and invitations across all tenants.
 */

const { query } = require('../../config/database');
const auditService = require('./auditService');
const { AppError } = require('../../middleware/errorHandler');

/**
 * List all organizations with pagination and filters
 */
const listOrganizations = async ({ limit = 50, offset = 0, status, search } = {}) => {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (status === 'active') {
    conditions.push('o.is_active = true');
  } else if (status === 'inactive') {
    conditions.push('o.is_active = false');
  }

  if (search) {
    conditions.push(`(o.name ILIKE $${paramIndex} OR o.slug ILIKE $${paramIndex})`);
    values.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) as total FROM organizations o ${whereClause}`,
    values,
  );

  const result = await query(
    `SELECT o.id, o.name, o.slug, o.owner_id, o.is_active, o.metadata,
            o.created_at, o.updated_at,
            u.email as owner_email, u.name as owner_name,
            (SELECT COUNT(*)::int FROM org_members om WHERE om.org_id = o.id) as member_count
     FROM organizations o
     JOIN users u ON o.owner_id = u.id
     ${whereClause}
     ORDER BY o.created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...values, limit, offset],
  );

  return {
    organizations: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

/**
 * Get a single organization with members and invitations
 */
const getOrganizationById = async (orgId) => {
  const orgResult = await query(
    `SELECT o.*, u.email as owner_email, u.name as owner_name
     FROM organizations o
     JOIN users u ON o.owner_id = u.id
     WHERE o.id = $1`,
    [orgId],
  );

  if (!orgResult.rows[0]) {
    throw new AppError('Organization not found.', 404, 'ORG_NOT_FOUND');
  }

  const members = await query(
    `SELECT om.id, om.user_id, om.role, om.joined_at,
            u.email as user_email, u.name as user_name
     FROM org_members om
     JOIN users u ON om.user_id = u.id
     WHERE om.org_id = $1
     ORDER BY om.joined_at ASC`,
    [orgId],
  );

  const invitations = await query(
    `SELECT oi.id, oi.email, oi.role, oi.invited_by, oi.expires_at,
            oi.accepted_at, oi.created_at,
            u.email as invited_by_email
     FROM org_invitations oi
     JOIN users u ON oi.invited_by = u.id
     WHERE oi.org_id = $1
     ORDER BY oi.created_at DESC`,
    [orgId],
  );

  return {
    ...orgResult.rows[0],
    members: members.rows,
    invitations: invitations.rows,
  };
};

/**
 * Suspend an organization
 */
const suspendOrganization = async (orgId, adminIp) => {
  const result = await query(
    `UPDATE organizations SET is_active = false, updated_at = NOW()
     WHERE id = $1 AND is_active = true
     RETURNING id, name, slug, is_active`,
    [orgId],
  );

  if (!result.rows[0]) {
    throw new AppError('Organization not found or already suspended.', 404, 'ORG_NOT_FOUND');
  }

  await auditService.logAction('organization.suspend', 'organization', orgId, {
    name: result.rows[0].name,
  }, adminIp);

  return result.rows[0];
};

/**
 * Activate an organization
 */
const activateOrganization = async (orgId, adminIp) => {
  const result = await query(
    `UPDATE organizations SET is_active = true, updated_at = NOW()
     WHERE id = $1 AND is_active = false
     RETURNING id, name, slug, is_active`,
    [orgId],
  );

  if (!result.rows[0]) {
    throw new AppError('Organization not found or already active.', 404, 'ORG_NOT_FOUND');
  }

  await auditService.logAction('organization.activate', 'organization', orgId, {
    name: result.rows[0].name,
  }, adminIp);

  return result.rows[0];
};

/**
 * Remove a member from an organization
 */
const removeMember = async (orgId, memberId, adminIp) => {
  const result = await query(
    `DELETE FROM org_members
     WHERE id = $1 AND org_id = $2
     RETURNING id, user_id, role`,
    [memberId, orgId],
  );

  if (!result.rows[0]) {
    throw new AppError('Member not found in this organization.', 404, 'MEMBER_NOT_FOUND');
  }

  await auditService.logAction('organization.remove_member', 'organization', orgId, {
    memberId, userId: result.rows[0].user_id, role: result.rows[0].role,
  }, adminIp);

  return result.rows[0];
};

module.exports = {
  listOrganizations, getOrganizationById,
  suspendOrganization, activateOrganization, removeMember,
};
