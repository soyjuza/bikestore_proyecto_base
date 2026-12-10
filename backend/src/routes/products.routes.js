const express = require('express');
const controller = require('../controllers/products.controller');
const { authenticate, optionalAuthenticate } = require('../middlewares/auth.middleware');
const { authorize } = require('../middlewares/role.middleware');
const { uploadProductoImagen, uploadProductoImagenes } = require('../middlewares/upload.middleware');

const router = express.Router();

// públicas: el catálogo se consulta sin cuenta (RF-01..04). ?todos=1 incluye inactivos solo para admin.
// filtros opcionales: ?categoria=montana  ?orden=asc|desc  ?q=texto
router.get('/', optionalAuthenticate, controller.list);
router.get('/:id', controller.getById);

// solo admin (RF-17..20)
router.post('/', authenticate, authorize('admin'), uploadProductoImagen, controller.create);
router.put('/:id', authenticate, authorize('admin'), uploadProductoImagen, controller.update);
router.patch('/:id/estado', authenticate, authorize('admin'), controller.setActive);

// fotos adicionales de la galería (hasta 5): se suben en el campo «imagenes» del FormData
router.post('/:id/imagenes', authenticate, authorize('admin'), uploadProductoImagenes, controller.addImages);
router.put('/:id/imagenes/orden', authenticate, authorize('admin'), controller.sortImages);
router.delete('/:id/imagenes/:idImagen', authenticate, authorize('admin'), controller.removeImage);
router.patch('/:id/imagenes/:idImagen/principal', authenticate, authorize('admin'), controller.makePrincipal);

module.exports = router;
