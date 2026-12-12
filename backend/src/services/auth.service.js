const crypto = require("crypto");
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const env = require("../config/env");
const mailer = require("../utils/mailer");
const { createToken } = require("../utils/jwt");
const AppError = require("../utils/AppError");
const { texto, correo, esCorreo, validarPasswordSegura } = require("../utils/validar");
const { correoRecuperacion, correoContrasenaCambiada } = require("../utils/plantillasCorreo");
const { registrar, taparCorreo } = require("../utils/actividad");

const MINUTOS_ENLACE = 30;
const ENLACE_INVALIDO = "El enlace ya no es válido. Solicite uno nuevo.";

// Hash de relleno para comparar cuando el correo no existe: así el inicio de sesión tarda lo mismo
// con un correo registrado que con uno inventado y no se puede saber cuál existe midiendo el tiempo.
const HASH_RELLENO = bcrypt.hashSync("no-es-una-cuenta", env.bcryptRounds);

// En la base de datos no se guarda el token del enlace sino su hash.
// Si alguien llegara a leer la tabla, no podría usar los enlaces pendientes.
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Revisa los datos del formulario de registro (los usa el registro de clientes y el del primer admin)
function datosRegistro(data) {
  const nombre = texto(data.nombre);
  const email = correo(data.email);
  const password = typeof data.password === "string" ? data.password : "";

  if (!nombre || !email || !password) {
    throw new AppError("Complete todos los campos.", 400);
  }
  validarPasswordSegura(password);
  if (!esCorreo(email)) {
    throw new AppError("Ingrese un correo electrónico válido.", 400);
  }
  if (nombre.length > 100) {
    throw new AppError("El nombre no puede tener más de 100 caracteres.", 400);
  }
  return { nombre, email, password };
}

async function insertarUsuario(conn, { nombre, email, password }, rol) {
  const [existing] = await conn.execute(
    "SELECT id_usuario FROM usuarios WHERE email = ?",
    [email],
  );

  if (existing.length) {
    throw new AppError("Este correo ya tiene una cuenta. Inicie sesión o recupere su contraseña.", 409);
  }

  const hash = await bcrypt.hash(password, env.bcryptRounds);

  try {
    const [result] = await conn.execute(
      "INSERT INTO usuarios (nombre, email, password, rol) VALUES (?,?,?,?)",
      [nombre, email, hash, rol],
    );
    return { id_usuario: result.insertId };
  } catch (error) {
    // dos registros con el mismo correo al mismo tiempo: el segundo choca con el UNIQUE
    if (error.code === "ER_DUP_ENTRY") {
      throw new AppError("Este correo ya tiene una cuenta. Inicie sesión o recupere su contraseña.", 409);
    }
    throw error;
  }
}

// RF-13, RF-14: los clientes se registran solos; el rol siempre es «cliente». Contraseña con bcrypt (RNF-05).
async function registerUser(data) {
  return insertarUsuario(pool, datosRegistro(data), "cliente");
}

// Primer administrador de una base nueva. Solo funciona mientras no exista ningún admin:
// después queda cerrada y los demás admins se nombran con PATCH /api/users/:id/rol.
// El candado evita que dos peticiones al mismo tiempo creen dos "primeros" admins.
async function registerFirstAdmin(data) {
  const datos = datosRegistro(data);
  const conn = await pool.getConnection();
  try {
    const [[candado]] = await conn.query("SELECT GET_LOCK('bikestore_admin_inicial', 5) AS ok");
    if (!candado.ok) {
      throw new AppError("Intente de nuevo en un momento.", 503);
    }
    const [admins] = await conn.execute("SELECT id_usuario FROM usuarios WHERE rol = 'admin' LIMIT 1");
    if (admins.length) {
      throw new AppError("Ya existe un administrador. Pídale a un admin que le asigne el rol.", 409);
    }
    return await insertarUsuario(conn, datos, "admin");
  } finally {
    await conn.query("SELECT RELEASE_LOCK('bikestore_admin_inicial')").catch(() => {});
    conn.release();
  }
}

// RF-15
async function loginUser(data) {
  const email = correo(data.email);
  const password = typeof data.password === "string" ? data.password : "";

  if (!email || !password) {
    throw new AppError("Complete todos los campos.", 400);
  }

  const [rows] = await pool.execute(
    "SELECT id_usuario, nombre, email, password, rol, activo, created_at FROM usuarios WHERE email = ?",
    [email],
  );

  const user = rows[0];
  const valid = await bcrypt.compare(password, user ? user.password : HASH_RELLENO);

  // el mismo mensaje para correo o contraseña equivocados: no se dice cuál de los dos falló
  if (!user || !valid) {
    await registrar({
      usuario: user,
      accion: "sesion_fallida",
      detalle: user ? "Contraseña equivocada" : `Correo no registrado: ${taparCorreo(email)}`,
    });
    throw new AppError("Correo o contraseña incorrectos.", 401);
  }

  if (!user.activo) {
    await registrar({ usuario: user, accion: "sesion_rechazada", detalle: "La cuenta está desactivada" });
    throw new AppError("Su cuenta está desactivada. Comuníquese con el administrador de la tienda.", 403);
  }

  const token = createToken(user);
  await registrar({ usuario: user, accion: "sesion_iniciada" });

  delete user.password;
  user.activo = Boolean(user.activo);

  return { user, token };
}

// RF-16: se envía al correo un enlace con un token de un solo uso que dura 30 minutos
async function requestPasswordReset(emailRecibido) {
  const email = correo(emailRecibido);

  if (!email) {
    throw new AppError("Ingrese su correo electrónico.", 400);
  }
  if (!esCorreo(email)) {
    throw new AppError("Ingrese un correo electrónico válido.", 400);
  }

  const [rows] = await pool.execute(
    "SELECT id_usuario, nombre, activo FROM usuarios WHERE email = ?",
    [email],
  );
  const user = rows[0];

  // Se responde siempre lo mismo, exista o no el correo y esté activa o no la cuenta: así nadie
  // puede averiguar qué correos tienen cuenta pidiendo recuperaciones. Si no hay a quién enviarle,
  // se corta aquí en silencio y el controlador responde el mismo mensaje genérico.
  if (!user || !user.activo) {
    return;
  }

  // Límite por correo, además del límite por IP: así nadie llena de mensajes la bandeja de otra persona
  // cambiando de computador o de red.
  const [[recientes]] = await pool.execute(
    "SELECT COUNT(*) AS n FROM recuperaciones WHERE id_usuario = ? AND created_at > NOW() - INTERVAL 15 MINUTE",
    [user.id_usuario],
  );
  if (recientes.n >= env.limites.correo) {
    throw new AppError("Ya enviamos varios enlaces a este correo. Revise su bandeja de entrada y de spam, o espere 15 minutos.", 429);
  }

  const token = crypto.randomBytes(32).toString("hex");

  // si había un enlace anterior sin usar, deja de servir: solo vale el último
  await pool.execute(
    "UPDATE recuperaciones SET usado = 1 WHERE id_usuario = ? AND usado = 0",
    [user.id_usuario],
  );
  await pool.execute(
    `INSERT INTO recuperaciones (id_usuario, token, expira) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ${MINUTOS_ENLACE} MINUTE))`,
    [user.id_usuario, hashToken(token)],
  );
  await registrar({ usuario: user, accion: "recuperacion_pedida", detalle: "Se envió el enlace al correo" });

  // El token va después de # y no de ?: lo que va después de # nunca sale del navegador,
  // así no queda guardado en los registros de ningún servidor ni se filtra a otras páginas.
  const enlace = `${env.frontendUrl}/recuperar#token=${token}`;

  try {
    await mailer.enviarCorreo({ para: email, ...correoRecuperacion({ nombre: user.nombre, enlace, minutos: MINUTOS_ENLACE }) });
  } catch (error) {
    // Si el correo no sale, se anota en la consola pero no se le avisa al cliente: la respuesta
    // es siempre la misma para no revelar si el correo existe.
    console.error("No se pudo enviar el correo de recuperación:", error.message);
  }
}

// Busca la recuperación vigente de un token. conn puede ser el pool o una conexión con transacción.
async function buscarRecuperacion(conn, token, bloquear = false) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
    throw new AppError(ENLACE_INVALIDO, 410);
  }

  const [rows] = await conn.execute(
    `SELECT id_recuperacion, id_usuario FROM recuperaciones
      WHERE token = ? AND usado = 0 AND expira > NOW() ${bloquear ? "FOR UPDATE" : ""}`,
    [hashToken(token)],
  );

  if (!rows.length) {
    throw new AppError(ENLACE_INVALIDO, 410);
  }

  return rows[0];
}

async function checkResetToken(token) {
  await buscarRecuperacion(pool, token);
}

async function resetPassword(token, password) {
  validarPasswordSegura(password);

  const hash = await bcrypt.hash(password, env.bcryptRounds);
  const conn = await pool.getConnection();
  let idUsuario;

  try {
    await conn.beginTransaction();

    const recuperacion = await buscarRecuperacion(conn, token, true);

    await conn.execute(
      "UPDATE usuarios SET password = ? WHERE id_usuario = ?",
      [hash, recuperacion.id_usuario],
    );
    // se gastan todos los enlaces del usuario, no solo este
    await conn.execute(
      "UPDATE recuperaciones SET usado = 1 WHERE id_usuario = ?",
      [recuperacion.id_usuario],
    );

    await conn.commit();
    idUsuario = recuperacion.id_usuario;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }

  await registrar({ usuario: { id_usuario: idUsuario }, accion: "contrasena_cambiada", detalle: "Con el enlace de recuperación" });
  // Sin await: la respuesta no espera a que Gmail entregue el aviso (tarda 2 o 3 segundos).
  avisarCambioDeContrasena(idUsuario);
}

// Correo de aviso después de cambiar la contraseña. Si no sale, el cambio ya quedó hecho:
// solo se anota el error y no se le muestra al usuario. Nunca lanza error, por eso se puede
// llamar sin esperar la respuesta.
async function avisarCambioDeContrasena(idUsuario) {
  try {
    const [rows] = await pool.execute("SELECT nombre, email FROM usuarios WHERE id_usuario = ?", [idUsuario]);
    if (!rows.length) return;
    await mailer.enviarCorreo({
      para: rows[0].email,
      ...correoContrasenaCambiada({ nombre: rows[0].nombre, enlaceRecuperar: `${env.frontendUrl}/recuperar` }),
    });
  } catch (error) {
    console.error("No se pudo enviar el aviso de cambio de contraseña:", error.message);
  }
}

module.exports = {
  registerUser, registerFirstAdmin, loginUser, requestPasswordReset, checkResetToken, resetPassword, avisarCambioDeContrasena,
};
