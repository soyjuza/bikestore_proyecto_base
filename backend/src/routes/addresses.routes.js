const express = require('express');
const controller = require('../controllers/addresses.controller');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

// direcciones de envío del cliente con sesión (máximo 5)
router.use(authenticate);

router.get('/', controller.list);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
