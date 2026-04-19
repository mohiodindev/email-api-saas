/**
 * Contact Routes (JWT-authenticated tenant API)
 *
 * ─── Contacts ──────────────────────────────────────────────────
 * POST   /api/v1/contacts                 Create contact
 * GET    /api/v1/contacts                 List contacts (search, tag, unsubscribed filters)
 * POST   /api/v1/contacts/import          CSV import (bulk upsert)
 * GET    /api/v1/contacts/:id             Get contact details + lists
 * PATCH  /api/v1/contacts/:id             Update contact
 * DELETE /api/v1/contacts/:id             Delete contact
 *
 * ─── Contact Lists ─────────────────────────────────────────────
 * POST   /api/v1/contacts/lists                     Create list
 * GET    /api/v1/contacts/lists                     List all lists
 * GET    /api/v1/contacts/lists/:listId             Get list
 * PATCH  /api/v1/contacts/lists/:listId             Update list
 * DELETE /api/v1/contacts/lists/:listId             Delete list
 * GET    /api/v1/contacts/lists/:listId/members     List members
 * POST   /api/v1/contacts/lists/:listId/members     Add contact to list
 * DELETE /api/v1/contacts/lists/:listId/members/:contactId  Remove from list
 */

const express = require('express');
const controller = require('../controllers/contactController');
const { authenticate } = require('../middleware/auth');
const {
  validateCreateContact,
  validateUpdateContact,
  validateContactId,
  validateListId,
  validateCreateList,
  validateAddToList,
  validateImportCsv,
} = require('../validators/contactValidator');

const router = express.Router();
router.use(authenticate);

// ─── Contact Lists (mounted before /:id to avoid route conflicts) ──
router.post('/lists', validateCreateList, controller.createList);
router.get('/lists', controller.getLists);
router.get('/lists/:listId', validateListId, controller.getList);
router.patch('/lists/:listId', validateListId, controller.updateList);
router.delete('/lists/:listId', validateListId, controller.deleteList);

// List members
router.get('/lists/:listId/members', validateListId, controller.getListMembers);
router.post('/lists/:listId/members', validateListId, validateAddToList, controller.addContactToList);
router.delete('/lists/:listId/members/:contactId', validateListId, controller.removeContactFromList);

// ─── Contacts ──────────────────────────────────────────────────
router.post('/import', validateImportCsv, controller.importCsv);
router.post('/', validateCreateContact, controller.createContact);
router.get('/', controller.listContacts);
router.get('/:id', validateContactId, controller.getContact);
router.patch('/:id', validateContactId, validateUpdateContact, controller.updateContact);
router.delete('/:id', validateContactId, controller.deleteContact);

module.exports = router;
