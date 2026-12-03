/* Backend simulado para el modo demo (VITE_USE_MOCK=true).
   Guarda todo en localStorage y aplica las mismas reglas que debe aplicar el backend real,
   para que el frontend se pueda usar completo mientras se construye la API.
   Cada función corresponde a un endpoint; ver README.md para la tabla de rutas. */
import { WEAK_PASSWORD, isStrongPassword } from '../../utils/password';
import { SEED_PRODUCTOS, SEED_USUARIOS } from '../../data/seed';
import { getUser } from '../../utils/storage';
import { EMAIL_RE, isoDate, today } from '../../utils/format';
import { pasaLuhn } from '../../utils/tarjeta';
import { MAX_DIRECCIONES, TIPOS_VIA, ciudadDireccion, lineaDireccion, municipio, validarDireccion } from '../../utils/direccion';

const KEY = 'bikestore-demo-v1';
const clone = (o) => JSON.parse(JSON.stringify(o));

class MockError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

// generador pseudoaleatorio con semilla: los pedidos de ejemplo salen iguales en cada equipo
function rng(a) {
    return function () {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function seedPedidos() {
    const r = rng(42);
    const out = [];
    const compradores = [2, 3, 5, 6, 4].map((id) => SEED_USUARIOS.find((u) => u.id_usuario === id));
    const pool = SEED_PRODUCTOS.filter((p) => p.activo);
    const start = new Date(2026, 7, 3);

    for (let i = 0; i < 30; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + Math.floor(i * 66 / 30 + r() * 2));
        const n = 1 + Math.floor(r() * 3);
        const items = [];
        const seen = {};
        for (let j = 0; j < n; j++) {
            const p = pool[Math.floor(r() * pool.length)];
            if (seen[p.id_producto]) continue;
            seen[p.id_producto] = 1;
            items.push({
                id_producto: p.id_producto, nombre: p.nombre, categoria: p.categoria, precio: p.precio,
                cantidad: p.categoria === 'accesorios' ? 1 + Math.floor(r() * 2) : 1
            });
        }
        const u = compradores[Math.floor(r() * compradores.length)];
        out.push({
            numero: 'BS-2026-' + String(i + 1).padStart(5, '0'),
            fecha: isoDate(d),
            id_usuario: u.id_usuario,
            cliente: u.nombre,
            email: u.email,
            items,
            total: items.reduce((a, l) => a + l.precio * l.cantidad, 0),
            ciudad: 'Palmira',
            direccion: 'Calle 30 # 28-14'
        });
    }
    return conEstado(out);
}

/* Estado del envío. En el backend real lo cambia el admin (PATCH /orders/:numero/estado).
   Los pedidos de ejemplo arrancan con un estado según su antigüedad para que el panel tenga de todo. */
export const ESTADOS_ENVIO = ['Pagado', 'En preparación', 'Enviado', 'Entregado'];

function conEstado(pedidos) {
    const ultimos = pedidos.length;
    pedidos.forEach((o, i) => {
        if (o.estado) return;
        const desdeElFinal = ultimos - 1 - i;
        o.estado = desdeElFinal < 2 ? 'Pagado' : desdeElFinal < 4 ? 'En preparación' : desdeElFinal < 6 ? 'Enviado' : 'Entregado';
    });
    return pedidos;
}

function fresh() {
    const pedidos = seedPedidos();
    return {
        productos: clone(SEED_PRODUCTOS),
        usuarios: clone(SEED_USUARIOS),
        pedidos,
        carritos: {},
        recuperaciones: {},
        direcciones: [],
        seqDireccion: 0,
        seqPedido: pedidos.length
    };
}

let DB = null;
try {
    DB = JSON.parse(localStorage.getItem(KEY));
} catch {
    DB = null;
}
if (!DB || !DB.productos || !DB.usuarios) DB = fresh();
// datos guardados antes de que existieran las direcciones
if (!DB.direcciones) Object.assign(DB, { direcciones: [], seqDireccion: 0 });
// datos guardados antes de que existiera el estado del envío
if (DB.pedidos.some((o) => !o.estado)) conEstado(DB.pedidos.sort((a, b) => (a.numero < b.numero ? -1 : 1)));

function save() {
    try {
        localStorage.setItem(KEY, JSON.stringify(DB));
    } catch {
        throw new MockError('No se pudo guardar en el navegador (almacenamiento lleno). Usa una imagen más liviana.', 507);
    }
}

// pequeña espera para que la interfaz se comporte como con una API real
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));

function publicUser(u) {
    const { password, ...rest } = u;
    return rest;
}

function findUser(id) {
    return DB.usuarios.find((u) => u.id_usuario === id) || null;
}

function userByEmail(email) {
    const e = String(email || '').trim().toLowerCase();
    return DB.usuarios.find((u) => u.email.toLowerCase() === e) || null;
}

// equivale a auth.middleware: la sesión guardada debe corresponder a una cuenta activa
function currentUser() {
    const s = getUser();
    const u = s && findUser(s.id_usuario);
    if (!u || !u.activo) throw new MockError('Token inválido o expirado', 401);
    return u;
}

// equivale a role.middleware (RF-30)
function requireAdmin() {
    const u = currentUser();
    if (u.rol !== 'admin') throw new MockError('No tienes permisos para realizar esta operación', 403);
    return u;
}

function findProduct(id) {
    return DB.productos.find((p) => p.id_producto === Number(id)) || null;
}

export function resetDemo() {
    DB = fresh();
    save();
}

/* ---------------- auth ---------------- */
export async function login({ email, password }) {
    await wait();
    if (!email || !password) throw new MockError('Complete todos los campos.');
    const u = userByEmail(email);
    if (!u || u.password !== password) throw new MockError('Correo o contraseña incorrectos.', 401);
    if (!u.activo) throw new MockError('Su cuenta está desactivada. Comuníquese con el administrador de la tienda.', 403);
    return { token: 'demo.' + u.id_usuario, user: publicUser(u) };
}

export async function register({ nombre, email, password }) {
    await wait();
    if (!nombre || !email || !password) throw new MockError('Complete todos los campos.');
    if (!isStrongPassword(password)) throw new MockError(WEAK_PASSWORD);
    if (!EMAIL_RE.test(email)) throw new MockError('Ingrese un correo electrónico válido.');
    if (userByEmail(email)) throw new MockError('Este correo ya tiene una cuenta.', 409);
    const id = Math.max(0, ...DB.usuarios.map((u) => u.id_usuario)) + 1;
    DB.usuarios.push({ id_usuario: id, nombre, email, password, rol: 'cliente', activo: true, created_at: today() });
    save();
    return { id_usuario: id };
}

// En el backend real se envía un correo con el enlace; aquí se devuelve el token para mostrar el correo simulado.
export async function requestPasswordReset(email) {
    await wait();
    if (!email) throw new MockError('Ingrese su correo electrónico.');
    const u = userByEmail(email);
    if (!u) throw new MockError('No hay una cuenta registrada con ese correo.', 404);
    const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
    DB.recuperaciones[token] = { id_usuario: u.id_usuario, expira: Date.now() + 30 * 60 * 1000, usado: false };
    save();
    return { token };
}

function validResetToken(token) {
    const r = DB.recuperaciones[token];
    if (!r || r.usado || r.expira < Date.now()) throw new MockError('El enlace ya no es válido. Solicite uno nuevo.', 410);
    return r;
}

export async function checkResetToken(token) {
    await wait(60);
    validResetToken(token);
    return { ok: true };
}

export async function resetPassword(token, password) {
    await wait();
    const r = validResetToken(token);
    if (!isStrongPassword(password)) throw new MockError(WEAK_PASSWORD);
    findUser(r.id_usuario).password = password;
    r.usado = true;
    save();
}

/* ---------------- productos ---------------- */
export async function listProducts({ incluirInactivos = false } = {}) {
    await wait(60);
    if (incluirInactivos) requireAdmin();
    return clone(DB.productos.filter((p) => incluirInactivos || p.activo));
}

export async function getProduct(id) {
    await wait(60);
    const p = findProduct(id);
    if (!p || !p.activo) throw new MockError('Producto no disponible', 404);
    return clone(p);
}

function validateProduct({ nombre, descripcion, precio, stock }) {
    if (!nombre || !descripcion || precio === '' || stock === '') throw new MockError('Complete todos los campos.');
    if (!(Number(precio) > 0)) throw new MockError('El precio debe ser mayor que cero.');
    if (!/^\d+$/.test(String(stock))) throw new MockError('Las existencias deben ser un número entero mayor o igual a cero.');
}

export async function createProduct(data) {
    await wait();
    requireAdmin();
    validateProduct(data);
    if (!data.imagen) throw new MockError('Agregue una imagen del producto.');
    const id = Math.max(0, ...DB.productos.map((p) => p.id_producto)) + 1;
    const p = {
        id_producto: id, nombre: data.nombre, descripcion: data.descripcion, categoria: data.categoria,
        precio: Math.round(Number(data.precio)), stock: Number(data.stock), activo: true, imagen: data.imagen, foto: null
    };
    DB.productos.unshift(p);
    save();
    return clone(p);
}

export async function updateProduct(id, data) {
    await wait();
    requireAdmin();
    validateProduct(data);
    const p = findProduct(id);
    if (!p) throw new MockError('Producto no encontrado', 404);
    Object.assign(p, {
        nombre: data.nombre, descripcion: data.descripcion, categoria: data.categoria,
        precio: Math.round(Number(data.precio)), stock: Number(data.stock)
    });
    if (data.imagen) {
        p.imagen = data.imagen;
        p.foto = null;
    }
    save();
    return clone(p);
}

export async function setProductActive(id, activo) {
    await wait(60);
    requireAdmin();
    const p = findProduct(id);
    if (!p) throw new MockError('Producto no encontrado', 404);
    p.activo = activo;
    save();
    return clone(p);
}

/* ---------------- carrito (queda guardado en la cuenta, RF-08) ---------------- */
export async function getCart() {
    await wait(40);
    const u = currentUser();
    return clone(DB.carritos[u.id_usuario] || []);
}

export async function saveCart(items) {
    await wait(40);
    const u = currentUser();
    DB.carritos[u.id_usuario] = items.map((i) => ({ id_producto: i.id_producto, cantidad: i.cantidad }));
    save();
    return clone(DB.carritos[u.id_usuario]);
}

/* ---------------- direcciones de envío (máximo 5 por cliente) ---------------- */
function conTexto(d) {
    const m = municipio(d.id_municipio);
    const full = { ...d, municipio: m.nombre, departamento: m.departamento, id_departamento: m.id_departamento };
    return { ...full, linea: lineaDireccion(full), ciudad: ciudadDireccion(full) };
}

function limpiarDireccion(data) {
    const m = municipio(String(data.id_municipio || ''));
    const d = { ...data, id_departamento: m?.id_departamento || '' };
    for (const k of ['barrio', 'numero_via', 'numero_cruce', 'numero_placa', 'complemento', 'descripcion', 'telefono']) d[k] = String(d[k] || '').trim();
    const problema = validarDireccion(d);
    if (problema) throw new MockError(problema[0]);
    if (!m) throw new MockError('Elija el departamento y el municipio de la lista.');
    if (!TIPOS_VIA.includes(d.tipo_via)) throw new MockError('Elija el tipo de vía de la lista.');
    return {
        id_municipio: m.id, barrio: d.barrio.replace(/\s+/g, ' '), tipo_via: d.tipo_via,
        numero_via: d.numero_via.replace(/\s+/g, ' ').toUpperCase(), numero_cruce: d.numero_cruce.replace(/\s+/g, ' ').toUpperCase(),
        numero_placa: d.numero_placa.toUpperCase(), complemento: d.complemento || null, descripcion: d.descripcion || null,
        telefono: d.telefono.replace(/[\s-]/g, '')
    };
}

function miDireccion(u, id) {
    const d = DB.direcciones.find((x) => x.id_direccion === Number(id) && x.id_usuario === u.id_usuario);
    if (!d) throw new MockError('Dirección no encontrada', 404);
    return d;
}

export async function listAddresses() {
    await wait(60);
    const u = currentUser();
    return DB.direcciones.filter((d) => d.id_usuario === u.id_usuario).map(conTexto);
}

export async function createAddress(data) {
    await wait(120);
    const u = currentUser();
    const limpio = limpiarDireccion(data);
    if (DB.direcciones.filter((d) => d.id_usuario === u.id_usuario).length >= MAX_DIRECCIONES) {
        throw new MockError(`Ya tienes ${MAX_DIRECCIONES} direcciones guardadas. Borra una para agregar otra.`, 409);
    }
    DB.seqDireccion += 1;
    const d = { id_direccion: DB.seqDireccion, id_usuario: u.id_usuario, ...limpio };
    DB.direcciones.push(d);
    save();
    return conTexto(d);
}

export async function updateAddress(id, data) {
    await wait(120);
    const d = miDireccion(currentUser(), id);
    Object.assign(d, limpiarDireccion(data));
    save();
    return conTexto(d);
}

export async function deleteAddress(id) {
    await wait(80);
    const u = currentUser();
    miDireccion(u, id);
    DB.direcciones = DB.direcciones.filter((d) => d.id_direccion !== Number(id));
    save();
}

/* ---------------- pedidos y pago simulado (RF-09 a RF-12) ---------------- */
export async function createOrder({ id_direccion, numeroCuenta }) {
    await wait(300);
    const u = currentUser();
    let envio;
    try {
        envio = conTexto(miDireccion(u, id_direccion));
    } catch {
        throw new MockError('Elija una de sus direcciones de envío guardadas.');
    }
    const items = (DB.carritos[u.id_usuario] || [])
        .map((i) => ({ i, p: findProduct(i.id_producto) }))
        .filter((x) => x.p && x.p.activo);
    if (!items.length) throw new MockError('Tu carrito está vacío.');

    for (const { i, p } of items) {
        if (i.cantidad > p.stock) throw new MockError(`Solo quedan ${p.stock} unidades de ${p.nombre}. Ajusta el carrito.`, 409);
    }

    const num = String(numeroCuenta).replace(/\D/g, '');
    if (!pasaLuhn(num)) throw new MockError('El número de tarjeta no es válido. Revise que esté bien escrito.');
    if (num.slice(-4) === '0000') throw new MockError('La pasarela rechazó el pago. Revise los datos de la cuenta o use otra.', 402);

    const lineas = items.map(({ i, p }) => {
        p.stock = Math.max(0, p.stock - i.cantidad);
        return { id_producto: p.id_producto, nombre: p.nombre, categoria: p.categoria, precio: p.precio, cantidad: i.cantidad };
    });
    DB.seqPedido += 1;
    const pedido = {
        numero: 'BS-' + today().slice(0, 4) + '-' + String(DB.seqPedido).padStart(5, '0'),
        fecha: today(),
        id_usuario: u.id_usuario,
        cliente: u.nombre,
        email: u.email,
        items: lineas,
        total: lineas.reduce((s, l) => s + l.precio * l.cantidad, 0),
        direccion: envio.linea,
        ciudad: envio.ciudad,
        telefono: envio.telefono,
        ultimos4: num.slice(-4),
        estado: 'Pagado'
    };
    DB.pedidos.push(pedido);
    DB.carritos[u.id_usuario] = [];
    save();
    return clone(pedido);
}

function byDateDesc(a, b) {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
    return a.numero < b.numero ? 1 : -1;
}

export async function listMyOrders() {
    await wait(60);
    const u = currentUser();
    return clone(DB.pedidos.filter((o) => o.id_usuario === u.id_usuario).sort(byDateDesc));
}

export async function getMyOrder(numero) {
    await wait(60);
    const u = currentUser();
    const o = DB.pedidos.find((x) => x.numero === numero && x.id_usuario === u.id_usuario);
    if (!o) throw new MockError('Pedido no encontrado', 404);
    return clone(o);
}

// Equivale a PATCH /orders/mine/:numero/direccion: solo mientras el pedido siga en «Pagado»
export async function changeOrderAddress(numero, id_direccion) {
    await wait(120);
    const u = currentUser();
    const o = DB.pedidos.find((x) => x.numero === numero && x.id_usuario === u.id_usuario);
    if (!o) throw new MockError('Pedido no encontrado', 404);
    let envio;
    try {
        envio = conTexto(miDireccion(u, id_direccion));
    } catch {
        throw new MockError('Elija una de sus direcciones de envío guardadas.');
    }
    if (o.estado !== 'Pagado') {
        throw new MockError(`El pedido ya está «${o.estado}». La dirección solo se puede cambiar antes de que empiecen a prepararlo.`, 409);
    }
    Object.assign(o, { direccion: envio.linea, ciudad: envio.ciudad, telefono: envio.telefono });
    save();
    return clone(o);
}

// Panel del admin: todos los pedidos (equivale a GET /orders?estado=&q=)
export async function listAllOrders({ estado = 'todos', q = '' } = {}) {
    await wait(60);
    requireAdmin();
    const t = q.trim().toLowerCase();
    return clone(DB.pedidos
        .filter((o) => (estado === 'todos' || o.estado === estado)
            && (!t || o.numero.toLowerCase().includes(t) || o.cliente.toLowerCase().includes(t) || o.email.toLowerCase().includes(t)))
        .sort(byDateDesc));
}

// Solo se avanza de a un paso (equivale a PATCH /orders/:numero/estado)
export async function advanceOrder(numero, estado) {
    await wait(120);
    requireAdmin();
    const o = DB.pedidos.find((x) => x.numero === numero);
    if (!o) throw new MockError('Pedido no encontrado', 404);
    const destino = ESTADOS_ENVIO.indexOf(estado);
    if (destino < 1) throw new MockError('Estado no válido', 400);
    if (o.estado !== ESTADOS_ENVIO[destino - 1]) {
        const siguiente = ESTADOS_ENVIO[ESTADOS_ENVIO.indexOf(o.estado) + 1];
        throw new MockError(siguiente ? `El pedido está en «${o.estado}»: solo puede pasar a «${siguiente}»` : 'El pedido ya fue entregado', 409);
    }
    o.estado = estado;
    save();
    return clone(o);
}

/* ---------------- usuarios ---------------- */
export async function updateMe({ nombre, email }) {
    await wait();
    const u = currentUser();
    if (!nombre || !email) throw new MockError('Complete todos los campos.');
    if (!EMAIL_RE.test(email)) throw new MockError('Ingrese un correo electrónico válido.');
    const other = userByEmail(email);
    if (other && other !== u) throw new MockError('Ese correo ya pertenece a otra cuenta.', 409);
    u.nombre = nombre;
    u.email = email;
    DB.pedidos.forEach((o) => {
        if (o.id_usuario === u.id_usuario) {
            o.cliente = nombre;
            o.email = email;
        }
    });
    save();
    return publicUser(u);
}

export async function changePassword({ actual, nueva }) {
    await wait();
    const u = currentUser();
    if (actual !== u.password) throw new MockError('La contraseña actual no es correcta.');
    if (!isStrongPassword(nueva)) throw new MockError(WEAK_PASSWORD);
    u.password = nueva;
    save();
}

export async function listUsers() {
    await wait(60);
    requireAdmin();
    return DB.usuarios.map(publicUser);
}

export async function updateUserRole(id, rol) {
    await wait(60);
    const me = requireAdmin();
    if (me.id_usuario === id) throw new MockError('No puedes cambiar tu propio rol.', 400);
    const u = findUser(id);
    if (!u) throw new MockError('Usuario no encontrado', 404);
    u.rol = rol === 'admin' ? 'admin' : 'cliente';
    save();
    return publicUser(u);
}

export async function setUserActive(id, activo) {
    await wait(60);
    const me = requireAdmin();
    if (me.id_usuario === id) throw new MockError('No puedes desactivar tu propia cuenta.', 400);
    const u = findUser(id);
    if (!u) throw new MockError('Usuario no encontrado', 404);
    u.activo = activo;
    save();
    return publicUser(u);
}

/* ---------------- reportes (RF-21 a RF-26) ---------------- */
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export async function getDashboard({ desde, hasta, categoria }) {
    await wait(60);
    requireAdmin();
    const lineOk = (l) => categoria === 'todas' || l.categoria === categoria;
    const pedidos = DB.pedidos.filter((o) => o.fecha >= desde && o.fecha <= hasta && o.items.some(lineOk));

    let ventas = 0;
    let unidades = 0;
    const porProducto = {};
    const porMes = {};
    const pedidosMes = {};
    pedidos.forEach((o) => {
        o.items.filter(lineOk).forEach((l) => {
            const v = l.precio * l.cantidad;
            ventas += v;
            unidades += l.cantidad;
            porProducto[l.id_producto] = porProducto[l.id_producto]
                || { id_producto: l.id_producto, nombre: l.nombre, imagen: findProduct(l.id_producto)?.imagen, cantidad: 0, valor: 0 };
            porProducto[l.id_producto].cantidad += l.cantidad;
            porProducto[l.id_producto].valor += v;
            const m = o.fecha.slice(0, 7);
            porMes[m] = (porMes[m] || 0) + v;
        });
        const m = o.fecha.slice(0, 7);
        pedidosMes[m] = (pedidosMes[m] || 0) + 1;
    });

    const masVendidos = Object.values(porProducto)
        .sort((a, b) => b.cantidad - a.cantidad || b.valor - a.valor)
        .slice(0, 5);

    const meses = [];
    const a = new Date(desde + 'T00:00:00');
    const b = new Date(hasta + 'T00:00:00');
    a.setDate(1);
    while (a <= b && meses.length < 14) {
        const k = isoDate(a).slice(0, 7);
        meses.push({ mes: k, etiqueta: MES[a.getMonth()] + ' ' + String(a.getFullYear()).slice(2), valor: porMes[k] || 0, pedidos: pedidosMes[k] || 0 });
        a.setMonth(a.getMonth() + 1);
    }

    const alertas = DB.productos
        .filter((p) => p.activo && p.stock <= 3)
        .sort((x, y) => x.stock - y.stock)
        .map((p) => ({ id_producto: p.id_producto, nombre: p.nombre, imagen: p.imagen, stock: p.stock }));

    return clone({
        ventas,
        pedidosCount: pedidos.length,
        unidades,
        masVendidos,
        meses,
        pedidos: pedidos.sort(byDateDesc),
        alertas
    });
}
