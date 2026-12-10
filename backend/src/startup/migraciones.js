const pool = require("../config/db");

// Cambios de la base que el servidor aplica solo al arrancar, para no tener que abrir
// la base de producción a mano. Cada cambio revisa primero si ya está hecho.
async function migraciones() {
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

module.exports = migraciones;
