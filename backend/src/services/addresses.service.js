const pool = require("../config/db");
const AppError = require("../utils/AppError");
const { texto, enteroPositivo } = require("../utils/validar");

/* Direcciones de envío guardadas por el cliente (varias por cuenta, como en las tiendas grandes).
   La dirección llega por partes y aquí se arma el texto que se copia en el pedido al pagar. */

const MAXIMO = 5;
const TIPOS_VIA = ["Calle", "Carrera", "Avenida", "Avenida Calle", "Avenida Carrera", "Diagonal", "Transversal", "Circular"];

// 30, 30A, 30 Bis, 30A Bis B, 30 Sur
const NUMERO_VIA = /^\d{1,3}\s?[A-Z]?(\s?BIS)?(\s?[A-Z])?(\s(SUR|ESTE))?$/i;
const PLACA = /^\d{1,3}[A-Z]?$/i;

const SELECT_DIRECCIONES = `
  SELECT d.id_direccion, d.id_municipio, m.nombre AS municipio, m.id_departamento, dp.nombre AS departamento,
         d.barrio, d.tipo_via, d.numero_via, d.numero_cruce, d.numero_placa, d.complemento, d.descripcion, d.telefono
    FROM direcciones d
    JOIN municipios m ON m.id_municipio = d.id_municipio
    JOIN departamentos dp ON dp.id_departamento = m.id_departamento`;

// Calle 30 # 28-14, Apto 201, barrio Zamorano (casa de reja negra)
function lineaDireccion(d) {
  let linea = `${d.tipo_via} ${d.numero_via} # ${d.numero_cruce}-${d.numero_placa}`;
  if (d.complemento) linea += `, ${d.complemento}`;
  linea += `, barrio ${d.barrio}`;
  if (d.descripcion) linea += ` (${d.descripcion})`;
  return linea;
}

// Palmira, Valle del Cauca. En Bogotá el municipio y el departamento se llaman igual y va una sola vez
function ciudadDireccion(d) {
  return d.municipio === d.departamento ? d.municipio : `${d.municipio}, ${d.departamento}`;
}

function formato(d) {
  return { ...d, linea: lineaDireccion(d), ciudad: ciudadDireccion(d) };
}

async function validar(data) {
  const limpio = {
    id_municipio: texto(data.id_municipio),
    barrio: texto(data.barrio).replace(/\s+/g, " "),
    tipo_via: texto(data.tipo_via),
    numero_via: texto(data.numero_via).replace(/\s+/g, " ").toUpperCase(),
    numero_cruce: texto(data.numero_cruce).replace(/\s+/g, " ").toUpperCase(),
    numero_placa: texto(data.numero_placa).toUpperCase(),
    complemento: texto(data.complemento).replace(/\s+/g, " ") || null,
    descripcion: texto(data.descripcion).replace(/\s+/g, " ") || null,
    telefono: texto(data.telefono).replace(/[\s-]/g, ""),
  };

  const obligatorios = ["id_municipio", "barrio", "tipo_via", "numero_via", "numero_cruce", "numero_placa", "telefono"];
  if (obligatorios.some((k) => !limpio[k])) {
    throw new AppError("Faltan datos de la dirección. Complete los campos marcados.", 400);
  }
  if (!/^\d{5}$/.test(limpio.id_municipio)) {
    throw new AppError("Elija el departamento y el municipio de la lista.", 400);
  }
  if (!TIPOS_VIA.includes(limpio.tipo_via)) {
    throw new AppError("Elija el tipo de vía de la lista.", 400);
  }
  if (!NUMERO_VIA.test(limpio.numero_via) || !NUMERO_VIA.test(limpio.numero_cruce) || !PLACA.test(limpio.numero_placa)) {
    throw new AppError("Revise los números de la dirección, por ejemplo Calle 30 # 28-14.", 400);
  }
  if (limpio.barrio.length < 2 || limpio.barrio.length > 60) {
    throw new AppError("Escriba el nombre del barrio (máximo 60 letras).", 400);
  }
  if ((limpio.complemento && limpio.complemento.length > 40) || (limpio.descripcion && limpio.descripcion.length > 100)) {
    throw new AppError("El complemento o la descripción de la vivienda son demasiado largos.", 400);
  }
  if (!/^3\d{9}$/.test(limpio.telefono)) {
    throw new AppError("Escriba un celular de 10 dígitos que empiece por 3, por ejemplo 3001234567.", 400);
  }

  const [municipios] = await pool.execute("SELECT id_municipio FROM municipios WHERE id_municipio = ?", [limpio.id_municipio]);
  if (!municipios.length) {
    throw new AppError("Elija el departamento y el municipio de la lista.", 400);
  }

  return limpio;
}

function idValido(id) {
  const n = enteroPositivo(id);
  if (!n) throw new AppError("Dirección no encontrada", 404);
  return n;
}

async function listAddresses(idUsuario) {
  const [rows] = await pool.execute(`${SELECT_DIRECCIONES} WHERE d.id_usuario = ? ORDER BY d.id_direccion`, [idUsuario]);
  return rows.map(formato);
}

// Siempre se busca con el dueño: un cliente no puede ver, cambiar ni usar la dirección de otro
async function getAddress(idUsuario, id, conn = pool) {
  const [rows] = await conn.execute(`${SELECT_DIRECCIONES} WHERE d.id_usuario = ? AND d.id_direccion = ?`, [idUsuario, idValido(id)]);
  if (!rows.length) throw new AppError("Dirección no encontrada", 404);
  return formato(rows[0]);
}

async function createAddress(idUsuario, data) {
  const d = await validar(data);
  const conn = await pool.getConnection();
  let id;
  try {
    await conn.beginTransaction();
    // se bloquea la cuenta para que dos solicitudes al tiempo no pasen del límite
    await conn.execute("SELECT id_usuario FROM usuarios WHERE id_usuario = ? FOR UPDATE", [idUsuario]);
    const [[{ total }]] = await conn.execute("SELECT COUNT(*) AS total FROM direcciones WHERE id_usuario = ?", [idUsuario]);
    if (total >= MAXIMO) {
      throw new AppError(`Ya tienes ${MAXIMO} direcciones guardadas. Borra una para agregar otra.`, 409);
    }
    const [result] = await conn.execute(
      `INSERT INTO direcciones (id_usuario, id_municipio, barrio, tipo_via, numero_via, numero_cruce, numero_placa,
                                complemento, descripcion, telefono)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [idUsuario, d.id_municipio, d.barrio, d.tipo_via, d.numero_via, d.numero_cruce, d.numero_placa, d.complemento, d.descripcion, d.telefono],
    );
    id = result.insertId;
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  return getAddress(idUsuario, id);
}

async function updateAddress(idUsuario, id, data) {
  const n = idValido(id);
  const d = await validar(data);
  const [result] = await pool.execute(
    `UPDATE direcciones
        SET id_municipio = ?, barrio = ?, tipo_via = ?, numero_via = ?, numero_cruce = ?, numero_placa = ?,
            complemento = ?, descripcion = ?, telefono = ?
      WHERE id_direccion = ? AND id_usuario = ?`,
    [d.id_municipio, d.barrio, d.tipo_via, d.numero_via, d.numero_cruce, d.numero_placa, d.complemento, d.descripcion, d.telefono, n, idUsuario],
  );
  if (!result.affectedRows) throw new AppError("Dirección no encontrada", 404);
  return getAddress(idUsuario, n);
}

// Los pedidos ya pagados no se tocan: guardan su propia copia de la dirección
async function deleteAddress(idUsuario, id) {
  const [result] = await pool.execute("DELETE FROM direcciones WHERE id_direccion = ? AND id_usuario = ?", [idValido(id), idUsuario]);
  if (!result.affectedRows) throw new AppError("Dirección no encontrada", 404);
}

module.exports = { listAddresses, getAddress, createAddress, updateAddress, deleteAddress, MAXIMO, TIPOS_VIA };
