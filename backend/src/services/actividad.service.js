const pool = require("../config/db");
const { texto, enteroPositivo, escaparLike } = require("../utils/validar");

const POR_PAGINA = 50;

// Qué muestra cada pestaña de la página «Actividad». Se escoge una de estas, nunca se arma con lo que llega.
const QUIEN = {
  todos: "1 = 1",
  admin: "a.rol = 'admin'",
  cliente: "a.rol = 'cliente'",
  fallidos: "a.accion IN ('sesion_fallida', 'sesion_rechazada', 'pago_rechazado')",
};

// Lista del registro, del más reciente al más viejo. No hay IP: la tabla no la tiene.
async function listActividad({ quien, q, pagina } = {}) {
  const condiciones = [QUIEN[quien] || QUIEN.todos];
  const valores = [];

  const busqueda = texto(q).slice(0, 60);
  if (busqueda) {
    const patron = `%${escaparLike(busqueda)}%`;
    condiciones.push("(u.nombre LIKE ? OR u.email LIKE ? OR a.referencia LIKE ? OR a.detalle LIKE ?)");
    valores.push(patron, patron, patron, patron);
  }

  const where = condiciones.join(" AND ");
  const [[{ total }]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM actividad a LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario WHERE ${where}`,
    valores,
  );

  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const actual = Math.min(enteroPositivo(pagina) || 1, paginas);

  const [rows] = await pool.query(
    `SELECT a.id_actividad, a.fecha, a.rol, a.accion, a.referencia, a.detalle,
            a.id_usuario, u.nombre, u.email
       FROM actividad a
       LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario
      WHERE ${where}
      ORDER BY a.fecha DESC, a.id_actividad DESC
      LIMIT ${POR_PAGINA} OFFSET ${(actual - 1) * POR_PAGINA}`,
    valores,
  );

  return { items: rows, total, pagina: actual, paginas };
}

module.exports = { listActividad, POR_PAGINA };
