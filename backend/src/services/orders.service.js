const pool = require("../config/db");
const AppError = require("../utils/AppError");
const { texto, pasaLuhn } = require("../utils/validar");
const { getAddress } = require("./addresses.service");

/* RF-09..12: pedido con número único y pago simulado.
   Los pagos van en su propia tabla (un pedido puede tener varios intentos);
   ultimos4 sale del pago aprobado.
   Formato que espera el frontend:
   { numero, fecha, estado, cliente, email, direccion, ciudad, telefono, ultimos4, total,
     items: [{ id_producto, nombre, categoria, precio, cantidad }] } */

const SELECT_PEDIDOS = `
  SELECT p.id_pedido, p.numero, p.fecha, p.estado, u.nombre AS cliente, u.email,
         p.direccion, p.ciudad, p.telefono, pg.ultimos4,
         d.id_producto, pr.nombre, pr.categoria, d.precio, d.cantidad
    FROM pedidos p
    JOIN usuarios u ON u.id_usuario = p.id_usuario
    LEFT JOIN pagos pg ON pg.id_pedido = p.id_pedido AND pg.estado = 'Aprobado'
    JOIN pedido_detalle d ON d.id_pedido = p.id_pedido
    JOIN productos pr ON pr.id_producto = d.id_producto`;

// La consulta trae una fila por producto; aquí se arma un pedido con su lista de items.
// El total no está guardado en la base: se calcula con cantidad × precio de cada item.
function agrupar(rows) {
  const pedidos = new Map();

  for (const row of rows) {
    if (!pedidos.has(row.id_pedido)) {
      pedidos.set(row.id_pedido, {
        numero: row.numero,
        fecha: row.fecha,
        estado: row.estado,
        cliente: row.cliente,
        email: row.email,
        direccion: row.direccion,
        ciudad: row.ciudad,
        telefono: row.telefono,
        ultimos4: row.ultimos4,
        total: 0,
        items: [],
      });
    }
    const pedido = pedidos.get(row.id_pedido);
    pedido.items.push({
      id_producto: row.id_producto,
      nombre: row.nombre,
      categoria: row.categoria,
      precio: Number(row.precio),
      cantidad: row.cantidad,
    });
    pedido.total += Number(row.precio) * row.cantidad;
  }

  return [...pedidos.values()];
}

// La tarjeta sirve hasta el último día del mes que trae impreso (08/29 vence al terminar agosto de 2029)
function tarjetaVencida(mes, anio, hoy = new Date()) {
  const finDelMes = new Date(2000 + anio, mes, 1);
  return finDelMes <= hoy;
}

function validarPago(data) {
  const cuenta = typeof data.numeroCuenta === "string" ? data.numeroCuenta.replace(/[\s-]/g, "") : "";
  const vence = texto(data.vence);

  if (!cuenta || !vence || data.id_direccion === undefined || data.id_direccion === null || data.id_direccion === "") {
    throw new AppError("Faltan datos de pago o de envío. Complete los campos marcados.", 400);
  }
  if (!/^\d{12,19}$/.test(cuenta)) {
    throw new AppError("El número de tarjeta o cuenta debe tener entre 12 y 19 dígitos.", 400);
  }
  if (!pasaLuhn(cuenta)) {
    throw new AppError("El número de tarjeta no es válido. Revise que esté bien escrito.", 400);
  }
  const fecha = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(vence);
  if (!fecha) {
    throw new AppError("Escriba el vencimiento con el formato MM/AA, por ejemplo 08/29.", 400);
  }
  if (tarjetaVencida(Number(fecha[1]), Number(fecha[2]))) {
    throw new AppError("La tarjeta está vencida. Revise la fecha o use otra.", 400);
  }

  return { cuenta, idDireccion: data.id_direccion };
}

// La dirección tiene que ser una de las guardadas por el mismo cliente.
// En el pedido queda una copia: si después la cambia o la borra, el pedido sigue diciendo a dónde se envió.
async function direccionDelPedido(idUsuario, idDireccion) {
  try {
    return await getAddress(idUsuario, idDireccion);
  } catch (error) {
    if (error.status === 404) {
      throw new AppError("Elija una de sus direcciones de envío guardadas.", 400);
    }
    throw error;
  }
}

// Convierte el carrito del cliente en una compra. Todo va en una transacción:
// si algo falla (sin existencias, pago rechazado) no se cambia nada.
async function createOrder(idUsuario, data) {
  const { cuenta, idDireccion } = validarPago(data);
  const envio = await direccionDelPedido(idUsuario, idDireccion);
  const conn = await pool.getConnection();
  let numero;
  let idPedido;
  let total = 0;
  let rechazado = false;

  try {
    await conn.beginTransaction();

    // mismo bloqueo que al guardar el carrito: mientras se paga nadie más lo modifica
    await conn.execute("SELECT id_usuario FROM usuarios WHERE id_usuario = ? FOR UPDATE", [idUsuario]);

    const [carritos] = await conn.execute(
      "SELECT id_pedido FROM pedidos WHERE id_usuario = ? AND estado = 'Carrito'",
      [idUsuario],
    );
    idPedido = carritos[0]?.id_pedido;

    // Los productos quedan bloqueados hasta el COMMIT para que dos clientes
    // no compren al tiempo la última unidad.
    const [lineas] = idPedido
      ? await conn.execute(
          `SELECT d.id_producto, d.cantidad, pr.nombre, pr.precio, pr.stock, pr.activo
             FROM pedido_detalle d
             JOIN productos pr ON pr.id_producto = d.id_producto
            WHERE d.id_pedido = ?
            ORDER BY d.id_producto
              FOR UPDATE`,
          [idPedido],
        )
      : [[]];

    const activas = lineas.filter((l) => l.activo);

    if (!activas.length) {
      throw new AppError("Tu carrito está vacío.", 400);
    }

    for (const l of activas) {
      if (l.cantidad > l.stock) {
        throw new AppError(`Solo quedan ${l.stock} unidades de ${l.nombre}. Ajusta el carrito.`, 409);
      }
    }

    // El precio se toma de la tabla productos en este momento, nunca de lo que envía el navegador.
    // Este total solo se usa para el monto del pago; en pedidos no se guarda.
    for (const l of activas) {
      total += Number(l.precio) * l.cantidad;
    }

    // Pago simulado: una cuenta terminada en 0000 es rechazada por la pasarela
    if (cuenta.endsWith("0000")) {
      rechazado = true;
      throw new AppError("La pasarela rechazó el pago. Revise los datos de la cuenta o use otra.", 402);
    }

    // los productos que inactivaron mientras estaban en el carrito no entran en la compra
    await conn.execute(
      `DELETE d FROM pedido_detalle d
         JOIN productos pr ON pr.id_producto = d.id_producto
        WHERE d.id_pedido = ? AND pr.activo = 0`,
      [idPedido],
    );

    for (const l of activas) {
      await conn.execute(
        "UPDATE pedido_detalle SET precio = ? WHERE id_pedido = ? AND id_producto = ?",
        [l.precio, idPedido, l.id_producto],
      );
      await conn.execute(
        "UPDATE productos SET stock = stock - ? WHERE id_producto = ?",
        [l.cantidad, l.id_producto],
      );
    }

    // RF-10: el número sale del id del pedido, por eso no se repite. Ej.: BS-2026-00031
    numero = `BS-${new Date().getFullYear()}-${String(idPedido).padStart(5, "0")}`;

    await conn.execute(
      `UPDATE pedidos
          SET estado = 'Pagado', fecha = NOW(), numero = ?, direccion = ?, ciudad = ?,
              telefono = ?
        WHERE id_pedido = ?`,
      [numero, envio.linea, envio.ciudad, envio.telefono, idPedido],
    );

    // del número de cuenta solo se guardan los últimos 4 dígitos
    await conn.execute(
      "INSERT INTO pagos (id_pedido, monto, ultimos4, estado) VALUES (?, ?, ?, 'Aprobado')",
      [idPedido, total, cuenta.slice(-4)],
    );

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    // el intento rechazado sí queda guardado; el pedido sigue en 'Carrito' y se puede volver a pagar
    if (rechazado) {
      await conn.execute(
        "INSERT INTO pagos (id_pedido, monto, ultimos4, estado) VALUES (?, ?, ?, 'Rechazado')",
        [idPedido, total, cuenta.slice(-4)],
      );
    }
    throw error;
  } finally {
    conn.release();
  }

  // el próximo carrito del cliente será un pedido nuevo (lo crea replaceCart cuando agregue algo)
  return getUserOrder(idUsuario, numero);
}

// Historial del cliente, del más reciente al más viejo. El carrito no cuenta como pedido.
async function listUserOrders(idUsuario) {
  const [rows] = await pool.execute(
    `${SELECT_PEDIDOS}
      WHERE p.id_usuario = ? AND p.estado <> 'Carrito'
      ORDER BY p.fecha DESC, p.id_pedido DESC, d.id_producto`,
    [idUsuario],
  );
  return agrupar(rows);
}

// Siempre se filtra por el dueño: un cliente no puede ver el pedido de otro aunque sepa el número
async function getUserOrder(idUsuario, numero) {
  if (typeof numero !== "string" || !/^BS-\d{4}-\d{5,10}$/.test(numero)) {
    throw new AppError("Pedido no encontrado", 404);
  }

  const [rows] = await pool.execute(
    `${SELECT_PEDIDOS}
      WHERE p.id_usuario = ? AND p.numero = ? AND p.estado <> 'Carrito'
      ORDER BY d.id_producto`,
    [idUsuario, numero],
  );

  if (!rows.length) {
    throw new AppError("Pedido no encontrado", 404);
  }

  return agrupar(rows)[0];
}

// El cliente puede cambiar a dónde se envía su pedido mientras siga en «Pagado», es decir,
// antes de que la tienda empiece a prepararlo (como en Mercado Libre antes de la guía de envío).
// Se vuelve a copiar el texto de la dirección elegida: el pedido sigue sin llave foránea hacia
// direcciones, así que no se forma ningún circuito y el historial no depende de la libreta.
async function changeOrderAddress(idUsuario, numero, idDireccion) {
  if (typeof numero !== "string" || !/^BS-\d{4}-\d{5,10}$/.test(numero)) {
    throw new AppError("Pedido no encontrado", 404);
  }
  if (idDireccion === undefined || idDireccion === null || idDireccion === "") {
    throw new AppError("Elija una de sus direcciones de envío guardadas.", 400);
  }
  const envio = await direccionDelPedido(idUsuario, idDireccion);

  // el estado va en el WHERE: si el administrador lo pasa a preparación al mismo tiempo, el cambio no entra
  const [result] = await pool.execute(
    `UPDATE pedidos SET direccion = ?, ciudad = ?, telefono = ?
      WHERE numero = ? AND id_usuario = ? AND estado = 'Pagado'`,
    [envio.linea, envio.ciudad, envio.telefono, numero, idUsuario],
  );

  if (!result.affectedRows) {
    const pedido = await getUserOrder(idUsuario, numero); // 404 si no existe o es de otro cliente
    throw new AppError(
      `El pedido ya está «${pedido.estado}». La dirección solo se puede cambiar antes de que empiecen a prepararlo.`,
      409,
    );
  }

  return getUserOrder(idUsuario, numero);
}

/* Estado del envío (lo cambia el administrador desde el panel).
   Solo se avanza de a un paso: Pagado -> En preparación -> Enviado -> Entregado.
   No se puede devolver ni saltar pasos. */
const ESTADOS_ENVIO = ["Pagado", "En preparación", "Enviado", "Entregado"];

// Todos los pedidos de la tienda (panel del admin). ?estado= filtra, ?q= busca por número, nombre o correo.
async function listAllOrders({ q, estado } = {}) {
  const where = ["p.estado <> 'Carrito'"];
  const params = [];

  if (estado !== undefined && estado !== "" && estado !== "todos") {
    if (!ESTADOS_ENVIO.includes(estado)) {
      throw new AppError("Estado no válido", 400);
    }
    where.push("p.estado = ?");
    params.push(estado);
  }

  const busqueda = typeof q === "string" ? q.trim().slice(0, 100) : "";
  if (busqueda) {
    where.push("(p.numero LIKE ? OR u.nombre LIKE ? OR u.email LIKE ?)");
    const like = `%${busqueda}%`;
    params.push(like, like, like);
  }

  const [rows] = await pool.execute(
    `${SELECT_PEDIDOS}
      WHERE ${where.join(" AND ")}
      ORDER BY p.fecha DESC, p.id_pedido DESC, d.id_producto`,
    params,
  );
  return agrupar(rows);
}

async function getOrder(numero) {
  const [rows] = await pool.execute(
    `${SELECT_PEDIDOS}
      WHERE p.numero = ? AND p.estado <> 'Carrito'
      ORDER BY d.id_producto`,
    [numero],
  );
  return rows.length ? agrupar(rows)[0] : null;
}

// Pasa el pedido al siguiente estado. El body trae el estado al que se quiere pasar
// para que dos administradores no avancen el mismo pedido dos veces sin darse cuenta.
async function advanceOrder(numero, estadoNuevo) {
  if (typeof numero !== "string" || !/^BS-\d{4}-\d{5,10}$/.test(numero)) {
    throw new AppError("Pedido no encontrado", 404);
  }
  const destino = ESTADOS_ENVIO.indexOf(estadoNuevo);
  if (destino < 1) {
    throw new AppError("Estado no válido", 400);
  }
  const anterior = ESTADOS_ENVIO[destino - 1];

  // el WHERE con el estado anterior hace que el cambio sea de un solo paso aunque lleguen dos solicitudes a la vez
  const [result] = await pool.execute(
    "UPDATE pedidos SET estado = ? WHERE numero = ? AND estado = ?",
    [estadoNuevo, numero, anterior],
  );

  if (!result.affectedRows) {
    const actual = await getOrder(numero);
    if (!actual) {
      throw new AppError("Pedido no encontrado", 404);
    }
    const siguiente = ESTADOS_ENVIO[ESTADOS_ENVIO.indexOf(actual.estado) + 1];
    throw new AppError(
      siguiente
        ? `El pedido está en «${actual.estado}»: solo puede pasar a «${siguiente}»`
        : "El pedido ya fue entregado",
      409,
    );
  }

  return getOrder(numero);
}

module.exports = {
  createOrder, listUserOrders, getUserOrder, changeOrderAddress, listAllOrders, advanceOrder, ESTADOS_ENVIO,
};
