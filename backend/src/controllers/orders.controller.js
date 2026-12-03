const ordersService = require('../services/orders.service');

async function create(req, res, next) {
    try {
        const data = await ordersService.createOrder(req.user.id_usuario, req.body);
        res.status(201).json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

async function listMine(req, res, next) {
    try {
        const data = await ordersService.listUserOrders(req.user.id_usuario);
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

async function getMine(req, res, next) {
    try {
        const data = await ordersService.getUserOrder(req.user.id_usuario, req.params.numero);
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

// El cliente cambia la dirección de su pedido mientras siga en «Pagado»
async function changeAddress(req, res, next) {
    try {
        const data = await ordersService.changeOrderAddress(req.user.id_usuario, req.params.numero, req.body.id_direccion);
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

// Panel del admin: todos los pedidos y cambio de estado del envío
async function listAll(req, res, next) {
    try {
        const data = await ordersService.listAllOrders({ q: req.query.q, estado: req.query.estado });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

async function advance(req, res, next) {
    try {
        const data = await ordersService.advanceOrder(req.params.numero, req.body?.estado);
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

module.exports = { create, listMine, getMine, changeAddress, listAll, advance };
