/**
 * Admin Mailbox Controller
 */
const adminMailboxService = require('../services/adminMailboxService');
const { success } = require('../../utils/response');
const { AppError } = require('../../middleware/errorHandler');

const listMailboxes = async (req, res, next) => {
  try {
    const { limit, offset, userId, domainId, status, search } = req.query;
    const result = await adminMailboxService.listMailboxes({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      userId, domainId, status, search,
    });
    return success(res, result);
  } catch (err) { next(err); }
};

const getMailbox = async (req, res, next) => {
  try {
    const result = await adminMailboxService.getMailboxById(req.params.id);
    return success(res, result);
  } catch (err) { next(err); }
};

const suspendMailbox = async (req, res, next) => {
  try {
    const result = await adminMailboxService.suspendMailbox(req.params.id, req.adminIp);
    return success(res, { message: 'Mailbox suspended.', mailbox: result });
  } catch (err) { next(err); }
};

const activateMailbox = async (req, res, next) => {
  try {
    const result = await adminMailboxService.activateMailbox(req.params.id, req.adminIp);
    return success(res, { message: 'Mailbox activated.', mailbox: result });
  } catch (err) { next(err); }
};

const updateQuota = async (req, res, next) => {
  try {
    const { quotaMb } = req.body;
    if (!quotaMb || typeof quotaMb !== 'number') {
      return next(new AppError('quotaMb (number) is required.', 400, 'VALIDATION_ERROR'));
    }
    const result = await adminMailboxService.updateQuota(req.params.id, quotaMb, req.adminIp);
    return success(res, { message: 'Quota updated.', mailbox: result });
  } catch (err) { next(err); }
};

module.exports = { listMailboxes, getMailbox, suspendMailbox, activateMailbox, updateQuota };
