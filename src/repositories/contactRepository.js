/**
 * Contact Repository
 * DB access for contacts, contact_lists, and contact_list_members.
 */

const { query, getClient } = require('../config/database');

// ─── Contact Lists ─────────────────────────────────────────────

const createList = async ({ userId, name, description }) => {
  const result = await query(
    `INSERT INTO contact_lists (user_id, name, description)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [userId, name, description || null],
  );
  return result.rows[0];
};

const findListById = async (id, userId) => {
  const result = await query(
    'SELECT * FROM contact_lists WHERE id = $1 AND user_id = $2',
    [id, userId],
  );
  return result.rows[0] || null;
};

const listLists = async (userId) => {
  const result = await query(
    'SELECT * FROM contact_lists WHERE user_id = $1 ORDER BY created_at DESC',
    [userId],
  );
  return result.rows;
};

const updateList = async (id, userId, { name, description }) => {
  const clauses = [];
  const values = [];
  let idx = 1;

  if (name !== undefined) {
    clauses.push(`name = $${idx++}`);
    values.push(name);
  }
  if (description !== undefined) {
    clauses.push(`description = $${idx++}`);
    values.push(description);
  }
  if (clauses.length === 0) {return findListById(id, userId);}

  clauses.push('updated_at = NOW()');
  values.push(id, userId);

  const result = await query(
    `UPDATE contact_lists SET ${clauses.join(', ')}
     WHERE id = $${idx++} AND user_id = $${idx}
     RETURNING *`,
    values,
  );
  return result.rows[0] || null;
};

const deleteList = async (id, userId) => {
  const result = await query(
    'DELETE FROM contact_lists WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, userId],
  );
  return result.rowCount > 0;
};

// ─── Contacts ──────────────────────────────────────────────────

const createContact = async ({ userId, email, firstName, lastName, metadata, tags }) => {
  const result = await query(
    `INSERT INTO contacts (user_id, email, first_name, last_name, metadata, tags)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
     RETURNING *`,
    [
      userId,
      email.toLowerCase(),
      firstName || null,
      lastName || null,
      JSON.stringify(metadata || {}),
      JSON.stringify(tags || []),
    ],
  );
  return result.rows[0];
};

const findContactById = async (id, userId) => {
  const result = await query(
    'SELECT * FROM contacts WHERE id = $1 AND user_id = $2',
    [id, userId],
  );
  return result.rows[0] || null;
};

const findContactByEmail = async (email, userId) => {
  const result = await query(
    'SELECT * FROM contacts WHERE email = $1 AND user_id = $2',
    [email.toLowerCase(), userId],
  );
  return result.rows[0] || null;
};

const listContacts = async (userId, { limit = 50, offset = 0, search, tag, unsubscribed } = {}) => {
  const conditions = ['user_id = $1'];
  const values = [userId];
  let idx = 2;

  if (search) {
    conditions.push(
      `(email ILIKE $${idx} OR first_name ILIKE $${idx} OR last_name ILIKE $${idx})`,
    );
    values.push(`%${search}%`);
    idx += 1;
  }

  if (tag) {
    conditions.push(`tags @> $${idx}::jsonb`);
    values.push(JSON.stringify([tag]));
    idx += 1;
  }

  if (unsubscribed !== undefined) {
    conditions.push(`is_unsubscribed = $${idx}`);
    values.push(unsubscribed);
    idx += 1;
  }

  const where = conditions.join(' AND ');

  const countResult = await query(
    `SELECT COUNT(*) AS total FROM contacts WHERE ${where}`,
    values,
  );

  const result = await query(
    `SELECT * FROM contacts WHERE ${where}
     ORDER BY created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    [...values, limit, offset],
  );

  return {
    contacts: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

const updateContact = async (id, userId, fields) => {
  const clauses = [];
  const values = [];
  let idx = 1;

  if (fields.email !== undefined) {
    clauses.push(`email = $${idx++}`);
    values.push(fields.email.toLowerCase());
  }
  if (fields.firstName !== undefined) {
    clauses.push(`first_name = $${idx++}`);
    values.push(fields.firstName);
  }
  if (fields.lastName !== undefined) {
    clauses.push(`last_name = $${idx++}`);
    values.push(fields.lastName);
  }
  if (fields.metadata !== undefined) {
    clauses.push(`metadata = $${idx++}::jsonb`);
    values.push(JSON.stringify(fields.metadata));
  }
  if (fields.tags !== undefined) {
    clauses.push(`tags = $${idx++}::jsonb`);
    values.push(JSON.stringify(fields.tags));
  }
  if (fields.isUnsubscribed !== undefined) {
    clauses.push(`is_unsubscribed = $${idx++}`);
    values.push(fields.isUnsubscribed);
    if (fields.isUnsubscribed) {
      clauses.push('unsubscribed_at = COALESCE(unsubscribed_at, NOW())');
    }
  }

  if (clauses.length === 0) {return findContactById(id, userId);}

  clauses.push('updated_at = NOW()');
  values.push(id, userId);

  const result = await query(
    `UPDATE contacts SET ${clauses.join(', ')}
     WHERE id = $${idx++} AND user_id = $${idx}
     RETURNING *`,
    values,
  );
  return result.rows[0] || null;
};

const deleteContact = async (id, userId) => {
  const result = await query(
    'DELETE FROM contacts WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, userId],
  );
  return result.rowCount > 0;
};

// ─── Bulk Operations ───────────────────────────────────────────

/**
 * Upsert multiple contacts in a single transaction.
 * On conflict (user_id, email): update first_name, last_name, metadata, tags.
 * Returns { created, updated, failed, contacts }.
 */
const bulkUpsert = async (userId, contacts) => {
  const client = await getClient();
  const results = { created: 0, updated: 0, failed: 0, errors: [], contacts: [] };

  try {
    await client.query('BEGIN');

    for (const c of contacts) {
      try {
        const res = await client.query(
          `INSERT INTO contacts (user_id, email, first_name, last_name, metadata, tags)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
           ON CONFLICT (user_id, email) DO UPDATE SET
             first_name = COALESCE(EXCLUDED.first_name, contacts.first_name),
             last_name = COALESCE(EXCLUDED.last_name, contacts.last_name),
             metadata = contacts.metadata || EXCLUDED.metadata,
             tags = (
               SELECT jsonb_agg(DISTINCT val)
               FROM jsonb_array_elements(contacts.tags || EXCLUDED.tags) AS val
             ),
             updated_at = NOW()
           RETURNING *, (xmax = 0) AS is_new`,
          [
            userId,
            c.email.toLowerCase(),
            c.firstName || c.first_name || null,
            c.lastName || c.last_name || null,
            JSON.stringify(c.metadata || {}),
            JSON.stringify(c.tags || []),
          ],
        );

        const row = res.rows[0];
        if (row.is_new) {
          results.created += 1;
        } else {
          results.updated += 1;
        }
        results.contacts.push(row);
      } catch (err) {
        results.failed += 1;
        results.errors.push({ email: c.email, error: err.message });
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* client may be aborted */ }
    throw err;
  } finally {
    client.release();
  }

  return results;
};

// ─── List Members ──────────────────────────────────────────────

const addToList = async (contactListId, contactId) => {
  const result = await query(
    `INSERT INTO contact_list_members (contact_list_id, contact_id)
     VALUES ($1, $2)
     ON CONFLICT (contact_list_id, contact_id) DO NOTHING
     RETURNING *`,
    [contactListId, contactId],
  );
  // Update count
  if (result.rowCount > 0) {
    await query(
      `UPDATE contact_lists SET contact_count = (
         SELECT COUNT(*) FROM contact_list_members WHERE contact_list_id = $1
       ), updated_at = NOW()
       WHERE id = $1`,
      [contactListId],
    );
  }
  return result.rows[0] || null;
};

const removeFromList = async (contactListId, contactId) => {
  const result = await query(
    'DELETE FROM contact_list_members WHERE contact_list_id = $1 AND contact_id = $2 RETURNING id',
    [contactListId, contactId],
  );
  if (result.rowCount > 0) {
    await query(
      `UPDATE contact_lists SET contact_count = (
         SELECT COUNT(*) FROM contact_list_members WHERE contact_list_id = $1
       ), updated_at = NOW()
       WHERE id = $1`,
      [contactListId],
    );
  }
  return result.rowCount > 0;
};

const listMembersOfList = async (contactListId, { limit = 50, offset = 0 } = {}) => {
  const countResult = await query(
    'SELECT COUNT(*) AS total FROM contact_list_members WHERE contact_list_id = $1',
    [contactListId],
  );

  const result = await query(
    `SELECT c.* FROM contacts c
     JOIN contact_list_members clm ON clm.contact_id = c.id
     WHERE clm.contact_list_id = $1
     ORDER BY clm.added_at DESC
     LIMIT $2 OFFSET $3`,
    [contactListId, limit, offset],
  );

  return {
    contacts: result.rows,
    total: parseInt(countResult.rows[0].total, 10),
    limit,
    offset,
  };
};

const listListsForContact = async (contactId, userId) => {
  const result = await query(
    `SELECT cl.* FROM contact_lists cl
     JOIN contact_list_members clm ON clm.contact_list_id = cl.id
     WHERE clm.contact_id = $1 AND cl.user_id = $2
     ORDER BY cl.name ASC`,
    [contactId, userId],
  );
  return result.rows;
};

/**
 * Add multiple contacts to a list in one transaction.
 */
const bulkAddToList = async (contactListId, contactIds) => {
  const client = await getClient();
  let added = 0;

  try {
    await client.query('BEGIN');
    for (const contactId of contactIds) {
      const res = await client.query(
        `INSERT INTO contact_list_members (contact_list_id, contact_id)
         VALUES ($1, $2)
         ON CONFLICT (contact_list_id, contact_id) DO NOTHING
         RETURNING id`,
        [contactListId, contactId],
      );
      if (res.rowCount > 0) {added += 1;}
    }

    await client.query(
      `UPDATE contact_lists SET contact_count = (
         SELECT COUNT(*) FROM contact_list_members WHERE contact_list_id = $1
       ), updated_at = NOW()
       WHERE id = $1`,
      [contactListId],
    );

    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* */ }
    throw err;
  } finally {
    client.release();
  }

  return { added };
};

module.exports = {
  // Lists
  createList,
  findListById,
  listLists,
  updateList,
  deleteList,
  // Contacts
  createContact,
  findContactById,
  findContactByEmail,
  listContacts,
  updateContact,
  deleteContact,
  bulkUpsert,
  // List members
  addToList,
  removeFromList,
  listMembersOfList,
  listListsForContact,
  bulkAddToList,
};
