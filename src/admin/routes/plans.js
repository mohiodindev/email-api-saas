const { Router } = require('express');
const ctrl = require('../controllers/planController');
const router = Router();

router.get('/', ctrl.listPlans);

module.exports = router;
