import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";
import { app } from "../server.js";

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
const baseUrl = `http://127.0.0.1:${address.port}`;

after(() => new Promise((resolve) => server.close(resolve)));

test("GET /health responde ok", async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("GET / sirve la página", async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<title>Mini Inventario<\/title>/);
});

test("GET /productos.js sirve el módulo de datos", async () => {
  const response = await fetch(`${baseUrl}/productos.js`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /mini-inventario\.productos\.v1/);
});

test("una ruta desconocida devuelve 404", async () => {
  const response = await fetch(`${baseUrl}/no-existe`);
  assert.equal(response.status, 404);
});
