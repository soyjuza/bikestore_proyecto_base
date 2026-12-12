// Registro de actividad: qué queda guardado, quién lo puede ver y que nunca se guarda la IP
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { app, pool, request, reiniciarBD, crearUsuario, usuarioConSesion, bearer, cerrar } = require("./ayuda");

let admin;
let marta;

// última fila guardada con esa acción
async function ultima(accion) {
  const [rows] = await pool.execute(
    "SELECT * FROM actividad WHERE accion = ? ORDER BY id_actividad DESC LIMIT 1",
    [accion],
  );
  return rows[0];
}

before(async () => {
  await reiniciarBD();
  admin = await usuarioConSesion({ nombre: "Admin Tienda", email: "admin@bikestore.co", rol: "admin" });
  marta = await usuarioConSesion({ nombre: "Marta Lozano", email: "marta@correo.com" });
});

after(cerrar);

describe("Qué se guarda", () => {
  test("la tabla no tiene columna de IP ni de navegador", async () => {
    const [cols] = await pool.query(
      "SELECT column_name AS c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'actividad'",
    );
    const nombres = cols.map((x) => x.c.toLowerCase());
    assert.ok(!nombres.some((n) => /ip|agente|agent|navegador/.test(n)), nombres.join(", "));
  });

  test("inicio de sesión correcto, con su rol", async () => {
    const fila = await ultima("sesion_iniciada");
    assert.ok(fila);
    assert.ok(["admin", "cliente"].includes(fila.rol));
  });

  test("contraseña equivocada en una cuenta que existe", async () => {
    await request(app).post("/api/auth/login").send({ email: "marta@correo.com", password: "otraClave99" });
    const fila = await ultima("sesion_fallida");
    assert.equal(fila.id_usuario, marta.id);
    assert.equal(fila.rol, "cliente");
    assert.equal(fila.detalle, "Contraseña equivocada");
  });

  test("correo que no existe: sin usuario y con el correo tapado", async () => {
    await request(app).post("/api/auth/login").send({ email: "pirata@gmail.com", password: "loquesea123" });
    const fila = await ultima("sesion_fallida");
    assert.equal(fila.id_usuario, null);
    assert.equal(fila.detalle, "Correo no registrado: p•••@gmail.com");
  });

  test("cuenta desactivada que intenta entrar", async () => {
    await crearUsuario({ nombre: "Pedro Castaño", email: "pedro@correo.com", activo: 0 });
    await request(app).post("/api/auth/login").send({ email: "pedro@correo.com", password: "clave12345" });
    const fila = await ultima("sesion_rechazada");
    assert.equal(fila.detalle, "La cuenta está desactivada");
  });

  test("registro de un cliente nuevo", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ nombre: "Ana Ruiz", email: "ana@correo.com", password: "Bicicleta2026*" });
    assert.equal(res.status, 201);
    const fila = await ultima("cuenta_creada");
    assert.equal(fila.id_usuario, res.body.id_usuario);
    assert.equal(fila.rol, "cliente");
  });

  test("editar un producto guarda qué cambió", async () => {
    const res = await request(app).put("/api/products/10").set(bearer(admin.token))
      .send({ nombre: "Casco de ruta ventilado", descripcion: "Casco liviano con 18 entradas de aire y ajuste por dial trasero.", categoria: "accesorios", precio: 120000, stock: 30 });
    assert.equal(res.status, 200);
    const fila = await ultima("producto_editado");
    assert.equal(fila.id_usuario, admin.id);
    assert.equal(fila.rol, "admin");
    assert.equal(fila.referencia, "producto #10");
    assert.equal(fila.detalle, "Casco de ruta ventilado: Precio $100.000 → $120.000, existencias 24 → 30");
  });

  test("inactivar un producto", async () => {
    await request(app).patch("/api/products/10/estado").set(bearer(admin.token)).send({ activo: false });
    const fila = await ultima("producto_inactivado");
    assert.equal(fila.referencia, "producto #10");
  });

  test("desactivar una cuenta", async () => {
    await request(app).patch(`/api/users/${marta.id}/estado`).set(bearer(admin.token)).send({ activo: false });
    const fila = await ultima("usuario_desactivado");
    assert.equal(fila.referencia, `usuario #${marta.id}`);
    assert.equal(fila.detalle, "Marta Lozano");
  });
});

describe("GET /api/actividad", () => {
  test("solo el admin lo puede ver", async () => {
    const cliente = await usuarioConSesion({ nombre: "Luis", email: "luis@correo.com" });
    assert.equal((await request(app).get("/api/actividad")).status, 401);
    assert.equal((await request(app).get("/api/actividad").set(bearer(cliente.token))).status, 403);
  });

  test("lista del más reciente al más viejo, con nombre y sin IP", async () => {
    const res = await request(app).get("/api/actividad").set(bearer(admin.token));
    assert.equal(res.status, 200);
    const { items, total, pagina, paginas } = res.body.data;
    assert.ok(total >= 8);
    assert.equal(pagina, 1);
    assert.equal(paginas, 1);
    assert.ok(items[0].id_actividad > items[items.length - 1].id_actividad);
    assert.ok(items.some((i) => i.nombre === "Admin Tienda"));
    for (const i of items) assert.ok(!Object.keys(i).some((k) => /ip/i.test(k)));
  });

  test("filtra solo lo de los admins", async () => {
    const res = await request(app).get("/api/actividad?quien=admin").set(bearer(admin.token));
    assert.ok(res.body.data.items.length > 0);
    assert.ok(res.body.data.items.every((i) => i.rol === "admin"));
  });

  test("filtra los intentos fallidos", async () => {
    const res = await request(app).get("/api/actividad?quien=fallidos").set(bearer(admin.token));
    const acciones = new Set(res.body.data.items.map((i) => i.accion));
    assert.deepEqual([...acciones].sort(), ["sesion_fallida", "sesion_rechazada"]);
  });

  test("busca por texto, también en el detalle", async () => {
    const res = await request(app).get("/api/actividad?q=p•••@gmail").set(bearer(admin.token));
    assert.equal(res.body.data.items.length, 1);
    const nada = await request(app).get("/api/actividad?q=%25").set(bearer(admin.token));
    assert.equal(nada.body.data.total, 0); // el % se busca como letra, no como comodín
  });

  test("un filtro inventado muestra todo, no rompe la consulta", async () => {
    const res = await request(app).get("/api/actividad?quien=1;DROP TABLE actividad").set(bearer(admin.token));
    assert.equal(res.status, 200);
    assert.ok(res.body.data.total > 0);
  });
});
