import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";

const llamadas = [];
const sesion = {
  access_token: "token-de-prueba",
  user: { id: "usuario-1", email: "persona@example.com" }
};
let errorGetSession = null;
let errorSignIn = null;
let errorSignUp = null;
let errorSignOut = null;
let configuracionCliente = null;

const authMock = {
  async getSession() {
    llamadas.push(["getSession"]);
    return { data: { session: sesion }, error: errorGetSession };
  },
  async signInWithPassword(credentials) {
    llamadas.push(["signInWithPassword", credentials]);
    return { data: { session: sesion }, error: errorSignIn };
  },
  async signUp(credentials) {
    llamadas.push(["signUp", credentials]);
    return { data: { session: sesion, user: sesion.user }, error: errorSignUp };
  },
  async signOut() {
    llamadas.push(["signOut"]);
    return { error: errorSignOut };
  },
  onAuthStateChange(callback) {
    llamadas.push(["onAuthStateChange"]);
    callback("SIGNED_IN", sesion);
    return {
      data: {
        subscription: {
          unsubscribe() {
            llamadas.push(["unsubscribe"]);
          }
        }
      }
    };
  }
};

globalThis.__SUPABASE_CONFIG__ = {
  url: "https://ejemplo.supabase.co",
  key: "sb_publishable_prueba"
};
globalThis.supabase = {
  createClient(url, key, options) {
    configuracionCliente = { url, key, options };
    llamadas.push(["createClient", url, key, options]);
    return { auth: authMock };
  }
};

const {
  cerrarSesion,
  iniciarSesion,
  observarSesion,
  obtenerSesion,
  registrarUsuario
} = await import("../public/auth.js");

beforeEach(() => {
  llamadas.length = 0;
  errorGetSession = null;
  errorSignIn = null;
  errorSignUp = null;
  errorSignOut = null;
});

after(() => {
  delete globalThis.__SUPABASE_CONFIG__;
  delete globalThis.supabase;
});

test("crea el cliente con persistencia de sesión y configuración pública", () => {
  assert.deepEqual(configuracionCliente, {
    url: "https://ejemplo.supabase.co",
    key: "sb_publishable_prueba",
    options: { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }
  });
});

test("recupera la sesión vigente", async () => {
  assert.equal(await obtenerSesion(), sesion);
  assert.deepEqual(llamadas.at(-1), ["getSession"]);
});

test("inicia sesión normalizando el correo y conservando la contraseña", async () => {
  const result = await iniciarSesion("  Persona@Example.com ", "corta");
  assert.equal(result, sesion);
  assert.deepEqual(llamadas.at(-1), [
    "signInWithPassword",
    { email: "persona@example.com", password: "corta" }
  ]);
});

test("rechaza correo inválido y contraseña vacía antes de llamar a Supabase", async () => {
  await assert.rejects(
    iniciarSesion("correo-invalido", "password"),
    (error) => error.field === "email"
  );
  await assert.rejects(
    iniciarSesion("persona@example.com", ""),
    (error) => error.field === "password"
  );
  assert.equal(llamadas.some(([operation]) => operation === "signInWithPassword"), false);
});

test("registra una cuenta con contraseña de al menos ocho caracteres", async () => {
  const result = await registrarUsuario(" Persona@Example.com ", "password-segura");
  assert.equal(result.session, sesion);
  assert.equal(result.user, sesion.user);
  assert.deepEqual(llamadas.at(-1), [
    "signUp",
    { email: "persona@example.com", password: "password-segura" }
  ]);
});

test("rechaza un registro con contraseña corta sin llamar a Supabase", async () => {
  await assert.rejects(
    registrarUsuario("persona@example.com", "corta"),
    (error) => error.field === "password" && /8 caracteres/.test(error.message)
  );
  assert.equal(llamadas.some(([operation]) => operation === "signUp"), false);
});

test("traduce credenciales incorrectos al campo de contraseña", async () => {
  errorSignIn = { code: "invalid_credentials" };
  await assert.rejects(
    iniciarSesion("persona@example.com", "incorrecta"),
    (error) => error.field === "password" && /incorrectos/.test(error.message)
  );
});

test("traduce una cuenta duplicada al campo de correo", async () => {
  errorSignUp = { code: "user_already_exists" };
  await assert.rejects(
    registrarUsuario("persona@example.com", "password-segura"),
    (error) => error.field === "email" && /Ya existe/.test(error.message)
  );
});

test("traduce un correo sin confirmar aunque Supabase responda HTTP 400", async () => {
  errorSignIn = { code: "email_not_confirmed", status: 400 };
  await assert.rejects(
    iniciarSesion("persona@example.com", "password-segura"),
    (error) => error.field === "email" && /Confirma tu correo/.test(error.message)
  );
});

test("conserva el fallback de credenciales incorrectas para HTTP 400 sin código conocido", async () => {
  errorSignIn = { status: 400 };
  await assert.rejects(
    iniciarSesion("persona@example.com", "incorrecta"),
    (error) => error.field === "password" && /incorrectos/.test(error.message)
  );
});

test("no expone detalles de un fallo desconocido de Auth", async () => {
  errorGetSession = { message: "detalle interno", status: 500 };
  await assert.rejects(
    obtenerSesion(),
    (error) => error.message === "No se pudo recuperar la sesión. Intenta de nuevo."
  );
});

test("cierra la sesión en Supabase", async () => {
  await cerrarSesion();
  assert.deepEqual(llamadas.at(-1), ["signOut"]);
});

test("observa cambios de sesión y permite cancelar la suscripción", () => {
  const sesiones = [];
  const cancelar = observarSesion((nuevaSesion) => sesiones.push(nuevaSesion));
  assert.deepEqual(sesiones, [sesion]);
  cancelar();
  assert.deepEqual(llamadas.slice(-2), [["onAuthStateChange"], ["unsubscribe"]]);
});
