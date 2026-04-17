/**
 * Domain Routes
 * All routes require authentication (Bearer JWT)
 *
 * POST   /api/v1/domains              - Add a new domain
 * GET    /api/v1/domains              - List all domains
 * GET    /api/v1/domains/:domainId    - Get domain details
 * POST   /api/v1/domains/:domainId/verify    - Verify domain ownership
 * POST   /api/v1/domains/:domainId/check-dns - Check DNS records
 * DELETE /api/v1/domains/:domainId    - Deactivate domain
 */

const express = require('express');
const domainController = require('../controllers/domainController');
const { authenticate } = require('../middleware/auth');
const { requireActivePlan } = require('../middleware/planCheck.middleware');
const {
  validateAddDomain,
  validateDomainId,
} = require('../validators/domainValidator');

const router = express.Router();

// All domain routes require authentication
router.use(authenticate);

// Domain CRUD
router.post('/', requireActivePlan, validateAddDomain, domainController.addDomain);
router.get('/', domainController.listDomains);
router.get('/:domainId', validateDomainId, domainController.getDomain);
router.delete('/:domainId', requireActivePlan, validateDomainId, domainController.deleteDomain);

// Domain verification and DNS checks
router.post('/:domainId/verify', requireActivePlan, validateDomainId, domainController.verifyDomain);
router.post('/:domainId/check-dns', validateDomainId, domainController.checkDnsRecords);

module.exports = router;
