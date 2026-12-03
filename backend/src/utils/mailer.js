const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");
const env = require("../config/env");

let transporter = null;
const ESPERA_MAXIMA = 10000;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.port === 465,
      // con el puerto 587 la conexión empieza normal y se cifra con STARTTLS; se exige que se cifre
      requireTLS: env.mail.port !== 465,
      auth: env.mail.user ? { user: env.mail.user, pass: env.mail.password } : undefined,
      // si el servidor de correo no contesta, se deja de esperar a los 10 segundos
      connectionTimeout: ESPERA_MAXIMA,
      greetingTimeout: ESPERA_MAXIMA,
      socketTimeout: ESPERA_MAXIMA,
    });
  }
  return transporter;
}

const CARPETA_PRUEBA = path.join(__dirname, "..", "..", "correos-de-prueba");

// Sin servidor de correo, el HTML se guarda en backend/correos-de-prueba para poder verlo en el navegador.
// Las imágenes adjuntas (cid) se meten dentro del archivo para que se vean al abrirlo.
function guardarCopia({ para, asunto, html, adjuntos = [] }) {
  let pagina = html;
  for (const a of adjuntos) {
    const datos = fs.readFileSync(a.path).toString("base64");
    pagina = pagina.split(`cid:${a.cid}`).join(`data:image/png;base64,${datos}`);
  }
  fs.mkdirSync(CARPETA_PRUEBA, { recursive: true });
  const hora = new Date().toISOString().replace(/[:.]/g, "-");
  const nombre = `${hora}-${para.replace(/[^a-z0-9]+/gi, "_")}.html`;
  const archivo = path.join(CARPETA_PRUEBA, nombre);
  fs.writeFileSync(archivo, pagina);
  return archivo;
}

// Envía un correo. Si no hay servidor SMTP configurado (lo normal en el computador de cada uno),
// el mensaje se imprime en la consola y el HTML queda guardado para poder seguir probando.
// "BikeStore <correo@x.com>" -> { name: "BikeStore", email: "correo@x.com" }
function separarRemitente(texto) {
  const partes = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(texto);
  return partes ? { name: partes[1] || "BikeStore", email: partes[2] } : { email: texto.trim() };
}

// Envío por la API de Brevo. Va por HTTPS (puerto 443), que Railway no bloquea.
// Brevo no maneja imágenes cid, así que el logo se enlaza desde la dirección pública del backend.
async function enviarPorBrevo({ para, asunto, texto, html, adjuntos }) {
  let contenido = html;
  const sueltos = [];
  for (const a of adjuntos) {
    const nombre = path.basename(a.path);
    if (contenido && a.cid && env.mail.publicUrl) {
      contenido = contenido.split(`cid:${a.cid}`).join(`${env.mail.publicUrl}/correo/${nombre}`);
    } else {
      sueltos.push({ name: nombre, content: fs.readFileSync(a.path).toString("base64") });
    }
  }

  const respuesta = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.mail.brevoApiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: separarRemitente(env.mail.from),
      to: [{ email: para }],
      subject: asunto,
      textContent: texto,
      ...(contenido ? { htmlContent: contenido } : {}),
      ...(sueltos.length ? { attachment: sueltos } : {}),
    }),
    signal: AbortSignal.timeout(ESPERA_MAXIMA),
  });
  if (!respuesta.ok) {
    throw new Error(`Brevo respondió ${respuesta.status}: ${await respuesta.text()}`);
  }
}

async function enviarCorreo({ para, asunto, texto, html, adjuntos = [] }) {
  if (env.mail.brevoApiKey) {
    await enviarPorBrevo({ para, asunto, texto, html, adjuntos });
    return;
  }

  if (!env.mail.host) {
    if (env.nodeEnv !== "test") {
      const copia = html ? guardarCopia({ para, asunto, html, adjuntos }) : null;
      console.log(
        `\n--- Correo para ${para} (SMTP sin configurar) ---\n${asunto}\n\n${texto}\n` +
          (copia ? `\nVista del correo: ${copia}\n` : "") +
          "---\n",
      );
    }
    return;
  }

  await getTransporter().sendMail({
    from: env.mail.from,
    to: para,
    subject: asunto,
    text: texto,
    html,
    attachments: adjuntos,
  });
}

module.exports = { enviarCorreo };
