// Primer administrador de una base nueva: POST /api/auth/admin-inicial
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { app, pool, request, reiniciarBD, cerrar } = require("./ayuda");

before(reiniciarBD);
after(cerrar);

describe("Admin inicial", () => {
  const primero = { nombre: "Admin Uno", email: "admin1@correo.com", password: "Bicicleta2026*" };

  test("con datos incompletos responde 400 y no crea nada", async () => {
    const res = await request(app).post("/api/auth/admin-inicial").send({ email: "x@correo.com" });
    assert.equal(res.status, 400);
    const [[{ n }]] = await pool.execute("SELECT COUNT(*) AS n FROM usuarios");
    assert.equal(n, 0);
  });

  test("sin ningún admin en la base, crea uno con rol admin", async () => {
    const res = await request(app).post("/api/auth/admin-inicial").send(primero);
    assert.equal(res.status, 201);
    const [[user]] = await pool.execute("SELECT rol FROM usuarios WHERE email = ?", [primero.email]);
    assert.equal(user.rol, "admin");
  });

  test("el admin creado puede iniciar sesión y entrar a una ruta de admin", async () => {
    const login = await request(app).post("/api/auth/login").send({ email: primero.email, password: primero.password });
    assert.equal(login.status, 200);
    const res = await request(app).get("/api/users").set("Authorization", `Bearer ${login.body.token}`);
    assert.equal(res.status, 200);
  });

  test("cuando ya existe un admin, la ruta queda cerrada con 409", async () => {
    const res = await request(app).post("/api/auth/admin-inicial")
      .send({ nombre: "Intruso", email: "intruso@correo.com", password: "Bicicleta2026*" });
    assert.equal(res.status, 409);
    const [rows] = await pool.execute("SELECT id_usuario FROM usuarios WHERE email = 'intruso@correo.com'");
    assert.equal(rows.length, 0);
  });

  test("el registro normal sigue creando clientes aunque manden rol admin", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ nombre: "Cliente", email: "cliente@correo.com", password: "Bicicleta2026*", rol: "admin" });
    assert.equal(res.status, 201);
    const [[user]] = await pool.execute("SELECT rol FROM usuarios WHERE email = 'cliente@correo.com'");
    assert.equal(user.rol, "cliente");
  });
});
