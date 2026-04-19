/**
 * Contact Controller
 *
 * Handles HTTP requests for contacts and contact lists.
 */

const contactService = require('../services/contactService');

// ─── Contact Lists ─────────────────────────────────────────────

const createList = async (req, res, next) => {
  try {
    const list = await contactService.createList({
      userId: req.user.id,
      name: req.body.name,
      description: req.body.description,
    });
    res.status(201).json({ success: true, data: { list } });
  } catch (err) {
    next(err);
  }
};

const getLists = async (req, res, next) => {
  try {
    const lists = await contactService.getLists(req.user.id);
    res.json({ success: true, data: { lists } });
  } catch (err) {
    next(err);
  }
};

const getList = async (req, res, next) => {
  try {
    const list = await contactService.getList(req.user.id, req.params.listId);
    res.json({ success: true, data: { list } });
  } catch (err) {
    next(err);
  }
};

const updateList = async (req, res, next) => {
  try {
    const list = await contactService.updateList(req.user.id, req.params.listId, {
      name: req.body.name,
      description: req.body.description,
    });
    res.json({ success: true, data: { list } });
  } catch (err) {
    next(err);
  }
};

const deleteList = async (req, res, next) => {
  try {
    await contactService.deleteList(req.user.id, req.params.listId);
    res.json({ success: true, message: 'Contact list deleted.' });
  } catch (err) {
    next(err);
  }
};

// ─── Contacts ──────────────────────────────────────────────────

const createContact = async (req, res, next) => {
  try {
    const contact = await contactService.createContact({
      userId: req.user.id,
      email: req.body.email,
      firstName: req.body.first_name,
      lastName: req.body.last_name,
      metadata: req.body.metadata,
      tags: req.body.tags,
    });
    res.status(201).json({ success: true, data: { contact } });
  } catch (err) {
    next(err);
  }
};

const getContact = async (req, res, next) => {
  try {
    const contact = await contactService.getContact(req.user.id, req.params.id);
    res.json({ success: true, data: { contact } });
  } catch (err) {
    next(err);
  }
};

const listContacts = async (req, res, next) => {
  try {
    const result = await contactService.listContacts(req.user.id, {
      limit: req.query.limit ? parseInt(req.query.limit, 10) : 50,
      offset: req.query.offset ? parseInt(req.query.offset, 10) : 0,
      search: req.query.search,
      tag: req.query.tag,
      unsubscribed: req.query.unsubscribed !== undefined
        ? req.query.unsubscribed === 'true'
        : undefined,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const updateContact = async (req, res, next) => {
  try {
    const contact = await contactService.updateContact(req.user.id, req.params.id, {
      email: req.body.email,
      firstName: req.body.first_name,
      lastName: req.body.last_name,
      metadata: req.body.metadata,
      tags: req.body.tags,
      isUnsubscribed: req.body.is_unsubscribed,
    });
    res.json({ success: true, data: { contact } });
  } catch (err) {
    next(err);
  }
};

const deleteContact = async (req, res, next) => {
  try {
    await contactService.deleteContact(req.user.id, req.params.id);
    res.json({ success: true, message: 'Contact deleted.' });
  } catch (err) {
    next(err);
  }
};

// ─── CSV Import ────────────────────────────────────────────────

const importCsv = async (req, res, next) => {
  try {
    const csvText = req.body.csv;
    if (!csvText) {
      return res.status(400).json({
        success: false,
        error: { code: 'CSV_REQUIRED', message: 'CSV data is required in the "csv" field.' },
      });
    }

    const result = await contactService.importCsv(req.user.id, csvText, {
      listId: req.body.list_id,
      tags: req.body.tags,
    });

    res.status(200).json({
      success: true,
      data: {
        created: result.created,
        updated: result.updated,
        failed: result.failed,
        parseErrors: result.parseErrors,
        addedToList: result.addedToList || 0,
        listId: result.listId || null,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── List Members ──────────────────────────────────────────────

const addContactToList = async (req, res, next) => {
  try {
    await contactService.addContactToList(
      req.user.id,
      req.params.listId,
      req.body.contact_id,
    );
    res.status(201).json({ success: true, message: 'Contact added to list.' });
  } catch (err) {
    next(err);
  }
};

const removeContactFromList = async (req, res, next) => {
  try {
    await contactService.removeContactFromList(
      req.user.id,
      req.params.listId,
      req.params.contactId,
    );
    res.json({ success: true, message: 'Contact removed from list.' });
  } catch (err) {
    next(err);
  }
};

const getListMembers = async (req, res, next) => {
  try {
    const result = await contactService.getListMembers(
      req.user.id,
      req.params.listId,
      {
        limit: req.query.limit ? parseInt(req.query.limit, 10) : 50,
        offset: req.query.offset ? parseInt(req.query.offset, 10) : 0,
      },
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createList,
  getLists,
  getList,
  updateList,
  deleteList,
  createContact,
  getContact,
  listContacts,
  updateContact,
  deleteContact,
  importCsv,
  addContactToList,
  removeContactFromList,
  getListMembers,
};
