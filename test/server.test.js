import assert from "node:assert/strict";
import { once } from "node:events";
import { after, afterEach, test } from "node:test";
import { app } from "../server.js";

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
const baseUrl = `http://127.0.0.1:${address.port}`;
const configuracionOriginal = {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_KEY: process.env.SUPABASE_KEY
};

function restaurarConfiguracion() {
  for (const [nombre, valor] of Object.entries(configuracionOriginal)) {
    if (valor === undefined) {
      delete process.env[nombre];
    } else {
      process.env[nombre] = valor;
    }
  }
}

function configurar(url, key) {
  if (url === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = url;
  if (key === undefined) delete process.env.SUPABASE_KEY;
  else process.env.SUPABASE_KEY = key;
}

function claveLegacy(role) {
  const payload = Buffer.from(JSON.stringify({ role })).toString("base64url");
  return `cabecera.${payload}.firma`;
}

afterEach(restaurarConfiguracion);
after(() => new Promise((resolve) => server.close(resolve)));

test("GET /health responde ok y añade cabeceras de seguridad", async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-powered-by"), null);
});

test("GET / sirve la página con el paquete local y el módulo del cliente", async () => {
  const response = await fetch(`${baseUrl}/`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<title>Mini Inventario<\/title>/);
  assert.match(html, /src="\/vendor\/supabase\.js"/);
  assert.match(html, /src="\/config\.js"/);
  assert.match(html, /src="\/app\.js"/);
});

test("GET /productos.js sirve el módulo de datos asíncrono", async () => {
  const response = await fetch(`${baseUrl}/productos.js`);
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.match(body, /\.from\("productos"\)/);
  assert.doesNotMatch(body, /localStorage/);
});

test("GET /supabase.js sirve el módulo del navegador y /vendor/supabase.js el paquete", async () => {
  const moduleResponse = await fetch(`${baseUrl}/supabase.js`);
  assert.equal(moduleResponse.status, 200);
  assert.match(await moduleResponse.text(), /createClient/);

  const vendorResponse = await fetch(`${baseUrl}/vendor/supabase.js`);
  assert.equal(vendorResponse.status, 200);
  assert.match(vendorResponse.headers.get("content-type"), /javascript/);
  assert.ok((await vendorResponse.arrayBuffer()).byteLength > 100000);
});

test("GET /config.js devuelve null cuando falta configuración", async () => {
  configurar(undefined, undefined);
  const response = await fetch(`${baseUrl}/config.js`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(await response.text(), "window.__SUPABASE_CONFIG__ = null;");
});

test("GET /config.js expone una llave publishable pública", async () => {
  configurar("https://ejemplo.supabase.co", "sb_publishable_prueba");
  const response = await fetch(`${baseUrl}/config.js`);
  assert.equal(response.status, 200);
  assert.equal(
    await response.text(),
    'window.__SUPABASE_CONFIG__ = {"url":"https://ejemplo.supabase.co","key":"sb_publishable_prueba"};'
  );
});

test("GET /config.js admite una llave anon legacy", async () => {
  const key = claveLegacy("anon");
  configurar("http://127.0.0.1:54321", key);
  const response = await fetch(`${baseUrl}/config.js`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), new RegExp(key.replaceAll(".", "\\.")));
});

test("GET /config.js rechaza llaves secretas y service_role", async () => {
  for (const key of ["sb_secret_prueba", claveLegacy("service_role")]) {
    configurar("https://ejemplo.supabase.co", key);
    const response = await fetch(`${baseUrl}/config.js`);
    assert.equal(response.status, 503);
    assert.equal(await response.text(), "Configuración de Supabase no disponible");
  }
});

test("GET /config.js rechaza URLs HTTP que no sean locales", async () => {
  configurar("http://ejemplo.supabase.co", "sb_publishable_prueba");
  const response = await fetch(`${baseUrl}/config.js`);
  assert.equal(response.status, 503);
});

test("GET /config.js escapa caracteres que podrían cerrar el script", async () => {
  configurar("https://ejemplo.supabase.co", "sb_publishable_</script><script>alert(1)</script>");
  const response = await fetch(`${baseUrl}/config.js`);
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.equal(body.includes("<"), false);
  assert.match(body, /\\u003c\/script>/);
});

test("una ruta desconocida devuelve 404", async () => {
  const response = await fetch(`${baseUrl}/no-existe`);
  assert.equal(response.status, 404);
});
