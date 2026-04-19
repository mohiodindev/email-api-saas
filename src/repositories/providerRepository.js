/**
 * Provider Repository
 * Database queries for the providers + provider_domains tables.
 *
 * Returned rows include the *encrypted* smtp_pass — callers must
 * decrypt via src/utils/encryption.decrypt() before using.
 */

const { query } = require('../config/database');

const BASE_COLS = `
  id, name, type, smtp_host, smtp_port, smtp_user, smtp_pass,
  encryption, weight, is_active, max_connections,
  failure_count, last_failure_at, last_success_at,
  created_at, updated_at
`;

/**
 * Load all active providers mapped to a domain, preserving domain-level priority.
 *
 * If no provider_domains row exists for the domain, the query falls back to
 * all active providers that have NO domain mapping at all (treated as global
 * default pool). Providers that are mapped to *other* domains are excluded.
 */
const findActiveForDomain = async (domainId) => {
  const result = await query(
    `
    WITH mapped AS (
      SELECT pd.provider_id, pd.priority
      FROM provider_domains pd
      WHERE pd.domain_id = $1
    ),
    globally_unmapped AS (
      SELECT p.id AS provider_id, 50 AS priority
      FROM providers p
      WHERE NOT EXISTS (SELECT 1 FROM provider_domains pd WHERE pd.provider_id = p.id)
    ),
    candidates AS (
      SELECT provider_id, priority FROM mapped
      UNION ALL
      SELECT provider_id, priority FROM globally_unmapped
      WHERE NOT EXISTS (SELECT 1 FROM mapped)
    )
    SELECT ${BASE_COLS}, c.priority AS domain_priority
    FROM providers p
    JOIN candidates c ON c.provider_id = p.id
    WHERE p.is_active = true AND p.weight > 0
    ORDER BY c.priority ASC, p.weight DESC, p.name ASC
    `,
    [domainId],
  );
  return result.rows;
};

const findById = async (id) => {
  const result = await query(
    `SELECT ${BASE_COLS} FROM providers WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const findAll = async ({ includeInactive = false } = {}) => {
  const result = await query(
    `SELECT ${BASE_COLS} FROM providers
     ${includeInactive ? '' : 'WHERE is_active = true'}
     ORDER BY name ASC`,
  );
  return result.rows;
};

const create = async ({
  name,
  type,
  smtpHost,
  smtpPort,
  smtpUser,
  smtpPassEncrypted,
  encryption = 'tls',
  weight = 1,
  isActive = true,
  maxConnections = 10,
}) => {
  const result = await query(
    `INSERT INTO providers
       (name, type, smtp_host, smtp_port, smtp_user, smtp_pass,
        encryption, weight, is_active, max_connections)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING ${BASE_COLS}`,
    [
      name,
      type,
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPassEncrypted,
      encryption,
      weight,
      isActive,
      maxConnections,
    ],
  );
  return result.rows[0];
};

const update = async (id, fields) => {
  const allowed = [
    'name',
    'type',
    'smtp_host',
    'smtp_port',
    'smtp_user',
    'smtp_pass',
    'encryption',
    'weight',
    'is_active',
    'max_connections',
  ];

  const setClauses = [];
  const values = [];
  let idx = 1;

  for (const key of allowed) {
    if (key in fields) {
      setClauses.push(`${key} = $${idx++}`);
      values.push(fields[key]);
    }
  }

  if (setClauses.length === 0) {
    return findById(id);
  }

  setClauses.push('updated_at = NOW()');
  values.push(id);

  const result = await query(
    `UPDATE providers SET ${setClauses.join(', ')}
     WHERE id = $${idx}
     RETURNING ${BASE_COLS}`,
    values,
  );
  return result.rows[0] || null;
};

const remove = async (id) => {
  const result = await query(
    'DELETE FROM providers WHERE id = $1 RETURNING id',
    [id],
  );
  return result.rowCount > 0;
};

const recordSuccess = async (id) => {
  await query(
    `UPDATE providers
     SET last_success_at = NOW(), failure_count = 0, updated_at = NOW()
     WHERE id = $1`,
    [id],
  );
};

const recordFailure = async (id) => {
  await query(
    `UPDATE providers
     SET last_failure_at = NOW(),
         failure_count = failure_count + 1,
         updated_at = NOW()
     WHERE id = $1`,
    [id],
  );
};

// --- provider_domains mapping helpers ---

const attachDomain = async (providerId, domainId, priority = 1) => {
  const result = await query(
    `INSERT INTO provider_domains (provider_id, domain_id, priority)
     VALUES ($1, $2, $3)
     ON CONFLICT ON CONSTRAINT uq_provider_domains_pair
     DO UPDATE SET priority = EXCLUDED.priority
     RETURNING id, provider_id, domain_id, priority, created_at`,
    [providerId, domainId, priority],
  );
  return result.rows[0];
};

const detachDomain = async (providerId, domainId) => {
  const result = await query(
    'DELETE FROM provider_domains WHERE provider_id = $1 AND domain_id = $2 RETURNING id',
    [providerId, domainId],
  );
  return result.rowCount > 0;
};

const listDomainsForProvider = async (providerId) => {
  const result = await query(
    `SELECT pd.id, pd.provider_id, pd.domain_id, pd.priority, pd.created_at,
            d.domain_name, d.is_verified
     FROM provider_domains pd
     JOIN domains d ON d.id = pd.domain_id
     WHERE pd.provider_id = $1
     ORDER BY pd.priority ASC`,
    [providerId],
  );
  return result.rows;
};

module.exports = {
  findActiveForDomain,
  findById,
  findAll,
  create,
  update,
  remove,
  recordSuccess,
  recordFailure,
  attachDomain,
  detachDomain,
  listDomainsForProvider,
};
