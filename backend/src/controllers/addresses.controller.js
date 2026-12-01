const addressesService = require('../services/addresses.service');

async function list(req, res, next) {
    try {
        res.json({ ok: true, data: await addressesService.listAddresses(req.user.id_usuario) });
    } catch (error) {
        next(error);
    }
}

async function create(req, res, next) {
    try {
        res.status(201).json({ ok: true, data: await addressesService.createAddress(req.user.id_usuario, req.body) });
    } catch (error) {
        next(error);
    }
}

async function update(req, res, next) {
    try {
        res.json({ ok: true, data: await addressesService.updateAddress(req.user.id_usuario, req.params.id, req.body) });
    } catch (error) {
        next(error);
    }
}

async function remove(req, res, next) {
    try {
        await addressesService.deleteAddress(req.user.id_usuario, req.params.id);
        res.json({ ok: true });
    } catch (error) {
        next(error);
    }
}

module.exports = { list, create, update, remove };
