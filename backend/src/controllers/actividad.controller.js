const actividadService = require('../services/actividad.service');

async function list(req, res, next) {
    try {
        const data = await actividadService.listActividad({ quien: req.query.quien, q: req.query.q, pagina: req.query.pagina });
        res.json({ ok: true, data });
    } catch (error) {
        next(error);
    }
}

module.exports = { list };
