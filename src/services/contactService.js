/**
 * Contact Service
 *
 * Business logic for contact lists, contacts, and CSV import.
 */

const contactRepository = require('../repositories/contactRepository');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

// ─── Contact Lists ─────────────────────────────────────────────

const createList = async ({ userId, name, description }) => {
  if (!name || !name.trim()) {
    throw new AppError('List name is required.', 400, 'LIST_NAME_REQUIRED');
  }

  try {
    const list = await contactRepository.createList({ userId, name: name.trim(), description });
    logger.info('Contact list created', { listId: list.id, userId, name: list.name });
    return list;
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('A list with this name already exists.', 409, 'LIST_EXISTS');
    }
    throw err;
  }
};

const getLists = (userId) => contactRepository.listLists(userId);

const getList = async (userId, id) => {
  const list = await contactRepository.findListById(id, userId);
  if (!list) {throw new AppError('Contact list not found.', 404, 'LIST_NOT_FOUND');}
  return list;
};

const updateList = async (userId, id, fields) => {
  const updated = await contactRepository.updateList(id, userId, fields);
  if (!updated) {throw new AppError('Contact list not found.', 404, 'LIST_NOT_FOUND');}
  return updated;
};

const deleteList = async (userId, id) => {
  const removed = await contactRepository.deleteList(id, userId);
  if (!removed) {throw new AppError('Contact list not found.', 404, 'LIST_NOT_FOUND');}
  return true;
};

// ─── Contacts ──────────────────────────────────────────────────

const createContact = async ({ userId, email, firstName, lastName, metadata, tags }) => {
  if (!email) {throw new AppError('Email is required.', 400, 'CONTACT_EMAIL_REQUIRED');}

  try {
    const contact = await contactRepository.createContact({
      userId, email, firstName, lastName, metadata, tags,
    });
    logger.info('Contact created', { contactId: contact.id, userId, email });
    return contact;
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('A contact with this email already exists.', 409, 'CONTACT_EXISTS');
    }
    throw err;
  }
};

const getContact = async (userId, id) => {
  const contact = await contactRepository.findContactById(id, userId);
  if (!contact) {throw new AppError('Contact not found.', 404, 'CONTACT_NOT_FOUND');}

  // Also fetch lists this contact belongs to
  const lists = await contactRepository.listListsForContact(id, userId);
  return { ...contact, lists };
};

const listContacts = (userId, opts) => contactRepository.listContacts(userId, opts);

const updateContact = async (userId, id, fields) => {
  const updated = await contactRepository.updateContact(id, userId, fields);
  if (!updated) {throw new AppError('Contact not found.', 404, 'CONTACT_NOT_FOUND');}
  return updated;
};

const deleteContact = async (userId, id) => {
  const removed = await contactRepository.deleteContact(id, userId);
  if (!removed) {throw new AppError('Contact not found.', 404, 'CONTACT_NOT_FOUND');}
  return true;
};

// ─── CSV Import ────────────────────────────────────────────────

/**
 * Parse CSV text and upsert contacts.
 *
 * Expected columns (case-insensitive, flexible naming):
 *   email (required), first_name/firstName, last_name/lastName, tags (comma-separated)
 *
 * Any other columns are stored in metadata.
 *
 * @param {string} userId
 * @param {string} csvText - Raw CSV string
 * @param {object} opts - { listId?: string, tags?: string[] }
 */
const importCsv = async (userId, csvText, { listId, tags: globalTags } = {}) => {
  if (!csvText || !csvText.trim()) {
    throw new AppError('CSV data is empty.', 400, 'CSV_EMPTY');
  }

  // Parse CSV manually (simple — no external dependency needed)
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) {
    throw new AppError('CSV must have a header row and at least one data row.', 400, 'CSV_TOO_SHORT');
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/['"]/g, ''));
  const emailIdx = headers.findIndex((h) => h === 'email' || h === 'e-mail' || h === 'email_address');
  if (emailIdx === -1) {
    throw new AppError('CSV must have an "email" column.', 400, 'CSV_NO_EMAIL_COLUMN');
  }

  const firstNameIdx = headers.findIndex((h) =>
    h === 'first_name' || h === 'firstname' || h === 'first name' || h === 'fname',
  );
  const lastNameIdx = headers.findIndex((h) =>
    h === 'last_name' || h === 'lastname' || h === 'last name' || h === 'lname',
  );
  const tagsIdx = headers.findIndex((h) => h === 'tags' || h === 'tag');

  // Identify metadata columns (everything except known fields)
  const knownIdxs = new Set([emailIdx, firstNameIdx, lastNameIdx, tagsIdx].filter((i) => i >= 0));
  const metadataHeaders = headers
    .map((h, i) => ({ name: h, idx: i }))
    .filter((x) => !knownIdxs.has(x.idx));

  const contacts = [];
  const parseErrors = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {continue;}

    // Simple CSV split (handles basic quoting)
    const cols = splitCsvLine(line);
    const email = (cols[emailIdx] || '').trim().replace(/['"]/g, '');

    if (!email || !email.includes('@')) {
      parseErrors.push({ line: i + 1, error: `Invalid or missing email: "${email}"` });
      continue;
    }

    const firstName = firstNameIdx >= 0 ? (cols[firstNameIdx] || '').trim().replace(/['"]/g, '') : null;
    const lastName = lastNameIdx >= 0 ? (cols[lastNameIdx] || '').trim().replace(/['"]/g, '') : null;

    // Parse tags: combine CSV column tags + global tags
    let contactTags = [];
    if (tagsIdx >= 0) {
      const rawTags = (cols[tagsIdx] || '').replace(/['"]/g, '');
      contactTags = rawTags.split(/[;|]/).map((t) => t.trim()).filter(Boolean);
    }
    if (globalTags && globalTags.length) {
      contactTags = [...new Set([...contactTags, ...globalTags])];
    }

    // Build metadata from remaining columns
    const metadata = {};
    for (const mh of metadataHeaders) {
      const val = (cols[mh.idx] || '').trim().replace(/['"]/g, '');
      if (val) {metadata[mh.name] = val;}
    }

    contacts.push({ email, firstName, lastName, tags: contactTags, metadata });
  }

  if (contacts.length === 0) {
    throw new AppError('No valid contacts found in CSV.', 400, 'CSV_NO_VALID_CONTACTS');
  }

  // Bulk upsert
  const result = await contactRepository.bulkUpsert(userId, contacts);

  // If a list was specified, add all contacts to it
  if (listId) {
    const list = await contactRepository.findListById(listId, userId);
    if (!list) {
      throw new AppError('Contact list not found.', 404, 'LIST_NOT_FOUND');
    }

    const contactIds = result.contacts.map((c) => c.id);
    const bulkResult = await contactRepository.bulkAddToList(listId, contactIds);
    result.addedToList = bulkResult.added;
    result.listId = listId;
  }

  result.parseErrors = parseErrors;

  logger.info('CSV import complete', {
    userId,
    created: result.created,
    updated: result.updated,
    failed: result.failed,
    parseErrors: parseErrors.length,
    listId: listId || null,
  });

  return result;
};

/**
 * Simple CSV line splitter that handles quoted fields.
 */
const splitCsvLine = (line) => {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' || char === "'") {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
};

// ─── List Members ──────────────────────────────────────────────

const addContactToList = async (userId, listId, contactId) => {
  const list = await contactRepository.findListById(listId, userId);
  if (!list) {throw new AppError('Contact list not found.', 404, 'LIST_NOT_FOUND');}

  const contact = await contactRepository.findContactById(contactId, userId);
  if (!contact) {throw new AppError('Contact not found.', 404, 'CONTACT_NOT_FOUND');}

  await contactRepository.addToList(listId, contactId);
  return true;
};

const removeContactFromList = async (userId, listId, contactId) => {
  const list = await contactRepository.findListById(listId, userId);
  if (!list) {throw new AppError('Contact list not found.', 404, 'LIST_NOT_FOUND');}

  const removed = await contactRepository.removeFromList(listId, contactId);
  if (!removed) {throw new AppError('Contact is not in this list.', 404, 'MEMBER_NOT_FOUND');}
  return true;
};

const getListMembers = async (userId, listId, opts) => {
  const list = await contactRepository.findListById(listId, userId);
  if (!list) {throw new AppError('Contact list not found.', 404, 'LIST_NOT_FOUND');}

  return contactRepository.listMembersOfList(listId, opts);
};

module.exports = {
  // Lists
  createList,
  getLists,
  getList,
  updateList,
  deleteList,
  // Contacts
  createContact,
  getContact,
  listContacts,
  updateContact,
  deleteContact,
  // Import
  importCsv,
  // Members
  addContactToList,
  removeContactFromList,
  getListMembers,
};
