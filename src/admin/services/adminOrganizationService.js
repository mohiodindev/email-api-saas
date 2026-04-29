/**
 * Admin Organization Service
 * View and manage organizations across all tenants.
 */

const { query } = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

const listOrganizations = async ({ limit = 50, offset = 0, search }) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (search) {
    conditions.push(`(o.name ILIKE $${idx} OR o.slug ILIKE $${idx})`);
    params.push(`%${search}%`);
    idx++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await query(
    `SELECT COUNT(*) FROM organizations o ${where}`,
    params,
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT o.*,
       (SELECT COUNT(*) FROM organization_members om WHERE om.organization_id = o.id) as member_count
     FROM organizations o ${where}
     ORDER BY o.created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    params,
  );

  return {
    organizations: result.rows,
    total: parseInt(countResult.rows[0].count, 10),
    limit,
    offset,
  };
};

const getOrganization = async (id) => {
  const result = await query(
    `SELECT o.*,
       (SELECT COUNT(*) FROM organization_members om WHERE om.organization_id = o.id) as member_count
     FROM organizations o WHERE o.id = $1`,
    [id],
  );
  if (result.rowCount === 0) {
    throw new AppError('Organization not found.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

const getOrganizationMembers = async (orgId) => {
  const result = await query(
    `SELECT om.*, u.email, u.name
     FROM organization_members om
     JOIN users u ON u.id = om.user_id
     WHERE om.organization_id = $1
     ORDER BY om.joined_at DESC`,
    [orgId],
  );
  return result.rows;
};

const suspendOrganization = async (id) => {
  const result = await query(
    'UPDATE organizations SET status = \'suspended\', updated_at = NOW() WHERE id = $1 RETURNING *',
    [id],
  );
  if (result.rowCount === 0) {
    throw new AppError('Organization not found.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

const activateOrganization = async (id) => {
  const result = await query(
    'UPDATE organizations SET status = \'active\', updated_at = NOW() WHERE id = $1 RETURNING *',
    [id],
  );
  if (result.rowCount === 0) {
    throw new AppError('Organization not found.', 404, 'NOT_FOUND');
  }
  return result.rows[0];
};

module.exports = { listOrganizations, getOrganization, getOrganizationMembers, suspendOrganization, activateOrganization };
