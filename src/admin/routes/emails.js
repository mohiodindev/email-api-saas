const { Router } = require('express');
const ctrl = require('../controllers/emailController');
const router = Router();

router.get('/', ctrl.listEmails);
router.get('/:id', ctrl.getEmail);

module.exports = router;
