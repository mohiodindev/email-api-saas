/**
 * Email Validation Routes
 *
 * POST /validate/email        Validate a single email address
 * POST /validate/email/batch  Validate up to 100 email addresses
 *
 * Auth: API key (X-API-Key header)
 */

const { Router } = require('express');
const ctrl = require('../controllers/emailValidationController');

const router = Router();

router.post('/email', ctrl.validateSingle);
router.post('/email/batch', ctrl.validateBatch);

module.exports = router;
