const pool = require("../config/db");

// Guarda una fila en el registro de actividad. Nunca lanza error: si no se puede guardar,
// la acción del usuario ya se hizo y no se le debe mostrar un fallo por esto.
// No se guarda la IP ni el navegador: solo quién, qué, sobre qué y cuándo.
async function registrar({ usuario = null, accion, referencia = null, detalle = "" }) {
  try {
    await pool.execute(
      // si no se sabe el rol, se toma el que tiene la cuenta en este momento
      `INSERT INTO actividad (id_usuario, rol, accion, referencia, detalle)
       VALUES (?, COALESCE(?, (SELECT rol FROM usuarios WHERE id_usuario = ?)), ?, ?, ?)`,
      [
        usuario?.id_usuario ?? null,
        usuario?.rol ?? null,
        usuario?.id_usuario ?? null,
        accion,
        referencia ? String(referencia).slice(0, 60) : null,
        String(detalle).slice(0, 255),
      ],
    );
  } catch (error) {
    console.error("No se pudo guardar la actividad:", error.message);
  }
}

// p•••@gmail.com: para el intento fallido con un correo que no está registrado
function taparCorreo(email) {
  const [nombre, dominio] = String(email).split("@");
  if (!dominio) return "•••";
  return `${nombre.slice(0, 1)}•••@${dominio}`;
}

const pesos = (n) => `$${Number(n).toLocaleString("es-CO")}`;

module.exports = { registrar, taparCorreo, pesos };
