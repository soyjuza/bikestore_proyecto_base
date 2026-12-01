// Direcciones de envío guardadas por el cliente (varias por cuenta, máximo 5)
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { app, pool, request, reiniciarBD, usuarioConSesion, bearer, cerrar } = require("./ayuda");

const DIRECCION = {
  id_municipio: "76520",
  barrio: "Zamorano",
  tipo_via: "Calle",
  numero_via: "30",
  numero_cruce: "28",
  numero_placa: "14",
  complemento: "Apto 201",
  descripcion: "casa de reja negra",
  telefono: "310 456 7890",
};

let ana;
let luis;
let id;

const guardar = (usuario, datos) => request(app).post("/api/addresses").set(bearer(usuario.token)).send({ ...DIRECCION, ...datos });
const listar = (usuario) => request(app).get("/api/addresses").set(bearer(usuario.token));

before(async () => {
  await reiniciarBD();
  ana = await usuarioConSesion({ nombre: "Ana Restrepo", email: "ana@correo.com" });
  luis = await usuarioConSesion({ nombre: "Luis Vargas", email: "luis@correo.com" });
});

after(cerrar);

describe("Departamentos y municipios", () => {
  test("la base trae los 33 departamentos y los municipios del DANE", async () => {
    const [[{ deptos }]] = await pool.execute("SELECT COUNT(*) AS deptos FROM departamentos");
    const [[{ munis }]] = await pool.execute("SELECT COUNT(*) AS munis FROM municipios");
    const [[palmira]] = await pool.execute("SELECT nombre, id_departamento FROM municipios WHERE id_municipio = '76520'");
    assert.equal(deptos, 33);
    assert.ok(munis > 1100);
    assert.deepEqual({ ...palmira }, { nombre: "Palmira", id_departamento: "76" });
  });
});

describe("Mis direcciones", () => {
  test("una cuenta nueva no tiene direcciones", async () => {
    const res = await listar(ana);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, []);
  });

  test("guarda una dirección por partes y arma el texto para el pedido", async () => {
    const res = await guardar(ana);
    assert.equal(res.status, 201);
    id = res.body.data.id_direccion;
    assert.equal(res.body.data.linea, "Calle 30 # 28-14, Apto 201, barrio Zamorano (casa de reja negra)");
    assert.equal(res.body.data.ciudad, "Palmira, Valle del Cauca");
    assert.equal(res.body.data.telefono, "3104567890");
    assert.equal(res.body.data.id_departamento, "76");
  });

  test("en Bogotá la ciudad no se repite", async () => {
    const res = await guardar(ana, { id_municipio: "11001", complemento: "", descripcion: "" });
    assert.equal(res.body.data.ciudad, "Bogotá, D.C.");
    assert.equal(res.body.data.linea, "Calle 30 # 28-14, barrio Zamorano");
    await request(app).delete(`/api/addresses/${res.body.data.id_direccion}`).set(bearer(ana.token));
  });

  test("acepta números con letra, bis y sur", async () => {
    const res = await guardar(ana, { tipo_via: "Carrera", numero_via: "5a bis", numero_cruce: "12 Sur", numero_placa: "3b" });
    assert.equal(res.status, 201);
    assert.match(res.body.data.linea, /^Carrera 5A BIS # 12 SUR-3B/);
    await request(app).delete(`/api/addresses/${res.body.data.id_direccion}`).set(bearer(ana.token));
  });

  test("valida cada parte de la dirección", async () => {
    const malas = [
      { barrio: "" },
      { id_municipio: "99999" },
      { id_municipio: "Palmira" },
      { tipo_via: "Camino" },
      { numero_via: "treinta" },
      { numero_placa: "14-15" },
      { barrio: "x".repeat(61) },
      { complemento: "x".repeat(41) },
      { descripcion: "x".repeat(101) },
    ];
    for (const mala of malas) {
      assert.equal((await guardar(ana, mala)).status, 400, JSON.stringify(mala));
    }
  });

  test("el celular debe tener 10 dígitos y empezar por 3", async () => {
    for (const telefono of ["300abc4567", "300123456", "30012345678", "6021234567"]) {
      const res = await guardar(ana, { telefono });
      assert.equal(res.status, 400, telefono);
      assert.match(res.body.message, /10 dígitos/);
    }
  });

  test("edita una dirección propia", async () => {
    const res = await request(app).put(`/api/addresses/${id}`).set(bearer(ana.token)).send({ ...DIRECCION, barrio: "El Prado" });
    assert.equal(res.status, 200);
    assert.match(res.body.data.linea, /barrio El Prado/);
  });

  test("un cliente no puede ver, editar ni borrar la dirección de otro", async () => {
    assert.deepEqual((await listar(luis)).body.data, []);
    assert.equal((await request(app).put(`/api/addresses/${id}`).set(bearer(luis.token)).send(DIRECCION)).status, 404);
    assert.equal((await request(app).delete(`/api/addresses/${id}`).set(bearer(luis.token))).status, 404);
    assert.equal((await listar(ana)).body.data.length, 1);
  });

  test("máximo 5 direcciones por cliente", async () => {
    for (let i = 0; i < 4; i++) {
      assert.equal((await guardar(ana, { numero_placa: String(20 + i) })).status, 201);
    }
    const sexta = await guardar(ana, { numero_placa: "99" });
    assert.equal(sexta.status, 409);
    assert.match(sexta.body.message, /5 direcciones/);
    assert.equal((await listar(ana)).body.data.length, 5);
  });

  test("varias solicitudes al tiempo tampoco pasan del límite", async () => {
    await Promise.all([1, 2, 3, 4, 5, 6, 7].map((i) => guardar(luis, { numero_placa: String(i) })));
    assert.equal((await listar(luis)).body.data.length, 5);
  });

  test("borra una dirección y deja agregar otra", async () => {
    assert.equal((await request(app).delete(`/api/addresses/${id}`).set(bearer(ana.token))).status, 200);
    assert.equal((await listar(ana)).body.data.length, 4);
    assert.equal((await guardar(ana)).status, 201);
  });

  test("sin sesión no hay direcciones", async () => {
    assert.equal((await request(app).get("/api/addresses")).status, 401);
    assert.equal((await request(app).post("/api/addresses").send(DIRECCION)).status, 401);
  });
});
