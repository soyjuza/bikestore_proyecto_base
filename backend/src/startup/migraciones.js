const pool = require("../config/db");

// Cambios de la base que el servidor aplica solo al arrancar, para no tener que abrir
// la base de producción a mano. Cada cambio revisa primero si ya está hecho.
async function migraciones() {
  await tablaImagenes();
  await tablaActividad();
}

async function existe(tabla) {
  const [rows] = await pool.query(
    "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?",
    [tabla],
  );
  return rows.length > 0;
}

async function tablaImagenes() {
  const [tablas] = await pool.query(
    "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'producto_imagenes'",
  );
  if (tablas.length) return;

  await pool.query(`
    CREATE TABLE producto_imagenes (
      id_imagen INT AUTO_INCREMENT PRIMARY KEY,
      id_producto INT NOT NULL,
      archivo VARCHAR(255) NOT NULL,
      orden INT NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_producto) REFERENCES productos(id_producto) ON DELETE CASCADE
    )`);
  // la foto original de los productos de la demo pasa a ser su primera foto adicional
  const [r] = await pool.query(
    "INSERT INTO producto_imagenes (id_producto, archivo, orden) SELECT id_producto, foto, 1 FROM productos WHERE foto IS NOT NULL",
  );
  console.log(`Tabla producto_imagenes creada (${r.affectedRows} fotos copiadas de productos.foto)`);
}

// Registro de actividad (11/12/2026). Sin columna de IP a propósito.
async function tablaActividad() {
  if (await existe("actividad")) return;
  await pool.query(`
    CREATE TABLE actividad (
      id_actividad INT AUTO_INCREMENT PRIMARY KEY,
      fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      id_usuario INT NULL,
      rol ENUM('admin','cliente') NULL,
      accion VARCHAR(40) NOT NULL,
      referencia VARCHAR(60) NULL,
      detalle VARCHAR(255) NOT NULL DEFAULT '',
      FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
      INDEX idx_actividad_fecha (fecha)
    )`);
  console.log("Tabla actividad creada");
}

module.exports = migraciones;
