const express = require('express');
const controller = require('../controllers/orders.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const { authorize } = require('../middlewares/role.middleware');

const router = express.Router();

router.use(authenticate);

router.post('/', controller.create);              // RF-09..12: pago simulado + número único
router.get('/mine', controller.listMine);         // historial del cliente
router.get('/mine/:numero', controller.getMine);  // detalle de un pedido propio
router.patch('/mine/:numero/direccion', controller.changeAddress);  // body: { id_direccion } (solo en «Pagado»)

// administración: lista de pedidos y estado del envío
router.get('/', authorize('admin'), controller.listAll);                  // ?estado=Enviado&q=texto
router.patch('/:numero/estado', authorize('admin'), controller.advance);  // body: { estado } (solo el siguiente)

module.exports = router;
