const ordersService = require('../services/orders.service');
const { registrar, pesos } = require('../utils/actividad');

async function create(req, res, next) {
    try {
        const data = await ordersService.createOrder(req.user.id_usuario, req.body);
        await registrar({ usuario: req.user, accion: 'pedido_pagado', referencia: data.numero, detalle: `Total ${pesos(data.total)}` });
        res.status(201).json({ ok: true, data });
    } catch (error) {
        if (error.status === 402) {
            await registrar({ usuario: req.user, accion: 'pago_rechazado', detalle: 'La pasarela rechazó la tarjeta' });
        }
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
        await registrar({ usuario: req.user, accion: 'pedido_direccion', referencia: data.numero, detalle: `Nueva dirección en ${data.ciudad}` });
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
        await registrar({ usuario: req.user, accion: 'pedido_estado', referencia: data.numero, detalle: `Pasó a «${data.estado}»` });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

module.exports = { create, listMine, getMine, changeAddress, listAll, advance };
