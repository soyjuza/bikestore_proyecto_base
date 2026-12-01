// Pedidos en el panel del administrador: listado y estado del envío
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { app, request, reiniciarBD, usuarioConSesion, crearDireccion, bearer, cerrar } = require("./ayuda");

const PAGO = { numeroCuenta: "4111 1111 1111 1234", vence: "12/35" };
const envio = (usuario, datos = {}) => ({ id_direccion: usuario.direccion, ...PAGO, ...datos });

let admin;
let ana;
let numero;

const avanzar = (token, estado, num = numero) =>
  request(app).patch(`/api/orders/${num}/estado`).set(bearer(token)).send({ estado });

before(async () => {
  await reiniciarBD();
  admin = await usuarioConSesion({ nombre: "Admin Tienda", email: "admin@bikestore.co", rol: "admin" });
  ana = await usuarioConSesion({ nombre: "Ana Restrepo", email: "ana@correo.com" });
  ana.direccion = await crearDireccion(ana.id);

  await request(app).put("/api/cart").set(bearer(ana.token)).send({ items: [{ id_producto: 10, cantidad: 1 }] });
  const res = await request(app).post("/api/orders").set(bearer(ana.token)).send(envio(ana));
  numero = res.body.data.numero;
});

after(cerrar);

describe("Listado de pedidos del admin", () => {
  test("el admin ve los pedidos de todos los clientes", async () => {
    const res = await request(app).get("/api/orders").set(bearer(admin.token));
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].numero, numero);
    assert.equal(res.body.data[0].estado, "Pagado");
    assert.equal(res.body.data[0].cliente, "Ana Restrepo");
  });

  test("filtra por estado y busca por cliente", async () => {
    const enviados = await request(app).get("/api/orders?estado=Enviado").set(bearer(admin.token));
    assert.deepEqual(enviados.body.data, []);
    const porNombre = await request(app).get("/api/orders?q=restrepo").set(bearer(admin.token));
    assert.equal(porNombre.body.data.length, 1);
  });

  test("un estado que no existe se rechaza", async () => {
    const res = await request(app).get("/api/orders?estado=Perdido").set(bearer(admin.token));
    assert.equal(res.status, 400);
  });

  test("un cliente no puede ver el listado", async () => {
    const res = await request(app).get("/api/orders").set(bearer(ana.token));
    assert.equal(res.status, 403);
  });
});

describe("Estado del envío", () => {
  test("no se puede saltar de Pagado a Enviado", async () => {
    const res = await avanzar(admin.token, "Enviado");
    assert.equal(res.status, 409);
    assert.match(res.body.message, /solo puede pasar a «En preparación»/);
  });

  test("un cliente no puede cambiar el estado", async () => {
    const res = await avanzar(ana.token, "En preparación");
    assert.equal(res.status, 403);
  });

  test("avanza paso a paso hasta Entregado", async () => {
    for (const estado of ["En preparación", "Enviado", "Entregado"]) {
      const res = await avanzar(admin.token, estado);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.estado, estado);
    }
  });

  test("el cliente ve el estado real en su historial", async () => {
    const res = await request(app).get(`/api/orders/mine/${numero}`).set(bearer(ana.token));
    assert.equal(res.body.data.estado, "Entregado");
  });

  test("un pedido entregado no se puede devolver", async () => {
    const atras = await avanzar(admin.token, "En preparación");
    assert.equal(atras.status, 409);
    const pagado = await avanzar(admin.token, "Pagado");
    assert.equal(pagado.status, 400);
  });

  test("pedido que no existe", async () => {
    const res = await avanzar(admin.token, "En preparación", "BS-2026-99999");
    assert.equal(res.status, 404);
  });
});
