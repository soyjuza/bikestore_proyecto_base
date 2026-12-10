-- Para una base bikestore que ya existe: agrega las fotos adicionales de los productos sin borrar nada.
-- El backend también la crea solo al arrancar (src/startup/migraciones.js), así que normalmente no hace falta correrlo.
-- Si la base se crea desde cero con bikestore.sql no hace falta correr este archivo.
USE bikestore;
SET NAMES utf8mb4;

-- Fotos adicionales de cada producto (galería del detalle). Un producto tiene varias (1:N),
-- por eso no van como columnas de productos. La foto principal sigue en productos.imagen
-- (es la que sale en el catálogo, el carrito y los pedidos); aquí van hasta 5 más.
-- orden: posición en la galería (1, 2, 3...). Si el producto se borra, sus fotos también.
CREATE TABLE IF NOT EXISTS producto_imagenes (
    id_imagen INT AUTO_INCREMENT PRIMARY KEY,
    id_producto INT NOT NULL,
    archivo VARCHAR(255) NOT NULL,                           -- ruta /img/... o archivo en uploads/productos
    orden INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_producto) REFERENCES productos(id_producto) ON DELETE CASCADE
);

-- La foto original de los productos de la demo pasa a ser su primera foto adicional (solo si aún no tienen)
INSERT INTO producto_imagenes (id_producto, archivo, orden)
SELECT p.id_producto, p.foto, 1 FROM productos p
WHERE p.foto IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM producto_imagenes i WHERE i.id_producto = p.id_producto);
