const AppError = require("./AppError");

// usuario@dominio.co: el dominio solo lleva letras, números, guiones y puntos (no comas ni puntos seguidos)
const EMAIL_RE = /^[A-Za-z0-9_%+-]+(\.[A-Za-z0-9_%+-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

// Devuelve el texto sin espacios a los lados, o "" si no llegó un texto.
// Así un arreglo o un objeto en el JSON no llega nunca a la consulta.
function texto(valor) {
  return typeof valor === "string" ? valor.trim() : "";
}

// Algoritmo de Luhn: el último dígito de una tarjeta es de control y se calcula con los demás.
// De derecha a izquierda se duplica un dígito sí y otro no (si pasa de 9 se le resta 9),
// se suma todo y el total tiene que terminar en 0. Así se detecta un dígito mal escrito
// o dos dígitos cambiados de lugar antes de mandar el pago.
function pasaLuhn(numero) {
  let suma = 0;
  for (let i = 0; i < numero.length; i++) {
    let digito = Number(numero[numero.length - 1 - i]);
    if (i % 2 === 1) {
      digito *= 2;
      if (digito > 9) digito -= 9;
    }
    suma += digito;
  }
  return suma % 10 === 0;
}

function correo(valor) {
  return texto(valor).toLowerCase();
}

function esCorreo(valor) {
  return valor.length <= 150 && EMAIL_RE.test(valor);
}

// La contraseña no se recorta. bcrypt solo usa los primeros 72 bytes, por eso el máximo.
function esPassword(valor) {
  return typeof valor === "string" && valor.length >= 8 && Buffer.byteLength(valor) <= 72;
}

const PASSWORD_DEBIL =
  "La contraseña debe tener al menos 8 caracteres, con una mayúscula, una minúscula, un número y un carácter especial.";
const PASSWORD_LARGA = "La contraseña es demasiado larga.";

// Contraseña segura (HU05 y HU22): 8 caracteres o más, con mayúscula, minúscula, número y carácter especial.
// Se usa al crear la cuenta y cada vez que se cambia la contraseña; el inicio de sesión no la exige
// para que las cuentas viejas puedan seguir entrando.
function validarPasswordSegura(valor) {
  if (typeof valor !== "string" || valor.length < 8 || !/[a-zñ]/.test(valor) || !/[A-ZÑ]/.test(valor) ||
      !/\d/.test(valor) || !/[^A-Za-zÑñ0-9\s]/.test(valor)) {
    throw new AppError(PASSWORD_DEBIL, 400);
  }
  if (!esPassword(valor)) {
    throw new AppError(PASSWORD_LARGA, 400);
  }
}

// Para escribir un dato del usuario dentro de un correo en HTML sin que se interprete como código
function escaparHtml(valor) {
  return String(valor).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// "15" o 15 -> 15. Cualquier otra cosa -> null
function enteroPositivo(valor) {
  if (typeof valor === "number" && Number.isInteger(valor) && valor > 0) return valor;
  if (typeof valor === "string" && /^[1-9]\d{0,9}$/.test(valor)) return Number(valor);
  return null;
}

function booleano(valor, mensaje) {
  if (typeof valor !== "boolean") {
    throw new AppError(mensaje, 400);
  }
  return valor;
}

// 2026-08-01 y que además exista en el calendario
function esFecha(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(valor + "T00:00:00Z");
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

// Para buscar con LIKE sin que % y _ del usuario funcionen como comodines
function escaparLike(valor) {
  return valor.replace(/[\\%_]/g, "\\$&");
}

module.exports = {
  pasaLuhn,
  texto, correo, esCorreo, esPassword, validarPasswordSegura, escaparHtml, PASSWORD_DEBIL,
  enteroPositivo, booleano, esFecha, escaparLike,
};
