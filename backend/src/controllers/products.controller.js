const productsService = require('../services/products.service');
const { borrarArchivo } = require('../middlewares/upload.middleware');
const { booleano } = require('../utils/validar');
const { registrar, pesos } = require('../utils/actividad');

// «Precio $300.000 → $350.000, existencias 5 → 8»: lo que cambió al editar un producto
function cambios(antes, despues, fotoNueva) {
    const lista = [];
    if (antes.nombre !== despues.nombre) lista.push(`nombre «${antes.nombre}» → «${despues.nombre}»`);
    if (antes.precio !== despues.precio) lista.push(`precio ${pesos(antes.precio)} → ${pesos(despues.precio)}`);
    if (antes.stock !== despues.stock) lista.push(`existencias ${antes.stock} → ${despues.stock}`);
    if (antes.categoria !== despues.categoria) lista.push(`categoría ${antes.categoria} → ${despues.categoria}`);
    if (antes.descripcion !== despues.descripcion) lista.push('descripción');
    if (fotoNueva) lista.push('foto principal');
    if (!lista.length) return 'Guardado sin cambios';
    const texto = lista.join(', ');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const ref = (id) => `producto #${id}`;

async function list(req, res, next) {
    try {
        const todos = req.query.todos === '1' && req.user?.rol === 'admin';
        const data = await productsService.listProducts({
            incluirInactivos: todos,
            categoria: req.query.categoria,
            orden: req.query.orden,
            q: req.query.q
        });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

async function getById(req, res, next) {
    try {
        const data = await productsService.getProductById(req.params.id, { soloActivos: true });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

async function create(req, res, next) {
    try {
        const data = await productsService.createProduct(req.body, req.file?.filename);
        await registrar({ usuario: req.user, accion: 'producto_creado', referencia: ref(data.id_producto), detalle: `${data.nombre}, ${pesos(data.precio)}, ${data.stock} en existencias` });
        res.status(201).json({ ok: true, data });
    } catch (error) {
        // si los datos no pasaron la validación, la imagen que ya se había subido no se deja guardada
        await borrarArchivo(req.file);
        next(error);
    }
}

async function update(req, res, next) {
    try {
        const antes = await productsService.getProductById(req.params.id);
        const data = await productsService.updateProduct(req.params.id, req.body, req.file?.filename);
        await registrar({ usuario: req.user, accion: 'producto_editado', referencia: ref(data.id_producto), detalle: `${data.nombre}: ${cambios(antes, data, req.file)}` });
        res.json({ ok: true, data });
    } catch (error) {
        await borrarArchivo(req.file);
        next(error);
    }
}

async function setActive(req, res, next) {
    try {
        const activo = booleano(req.body.activo, 'Indique si el producto queda activo (true) o inactivo (false).');
        const data = await productsService.setProductActive(req.params.id, activo);
        await registrar({ usuario: req.user, accion: activo ? 'producto_activado' : 'producto_inactivado', referencia: ref(data.id_producto), detalle: data.nombre });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

// Fotos adicionales (galería del detalle)
async function addImages(req, res, next) {
    try {
        const data = await productsService.addImages(req.params.id, (req.files || []).map((f) => f.filename));
        const n = (req.files || []).length;
        await registrar({ usuario: req.user, accion: 'fotos_agregadas', referencia: ref(req.params.id), detalle: `${n} ${n === 1 ? 'foto' : 'fotos'}` });
        res.status(201).json({ ok: true, data });
    } catch (error) {
        await Promise.all((req.files || []).map(borrarArchivo));
        next(error);
    }
}

async function removeImage(req, res, next) {
    try {
        const data = await productsService.removeImage(req.params.id, req.params.idImagen);
        await registrar({ usuario: req.user, accion: 'foto_borrada', referencia: ref(req.params.id) });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

async function makePrincipal(req, res, next) {
    try {
        const data = await productsService.makePrincipal(req.params.id, req.params.idImagen);
        await registrar({ usuario: req.user, accion: 'foto_principal', referencia: ref(req.params.id) });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

async function sortImages(req, res, next) {
    try {
        const data = await productsService.sortImages(req.params.id, req.body.ids);
        await registrar({ usuario: req.user, accion: 'fotos_ordenadas', referencia: ref(req.params.id) });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

module.exports = { list, getById, create, update, setActive, addImages, removeImage, makePrincipal, sortImages };
