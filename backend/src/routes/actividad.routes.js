const express = require('express');
const controller = require('../controllers/actividad.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const { authorize } = require('../middlewares/role.middleware');

const router = express.Router();

// Registro de actividad: solo lo ve el administrador. ?quien=todos|admin|cliente|fallidos&q=texto&pagina=1
router.get('/', authenticate, authorize('admin'), controller.list);

module.exports = router;
