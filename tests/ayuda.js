// @ts-check
import { expect } from '@playwright/test';

const SUPABASE_URL = process.env.SUPABASE_URL;
const ANON_KEY = process.env.SUPABASE_KEY;
export const EMAIL = process.env.TEST_EMAIL;
export const PASSWORD = process.env.TEST_PASSWORD;

export function exigirEntorno() {
  const faltantes = Object.entries({
    SUPABASE_URL,
    SUPABASE_KEY: ANON_KEY,
    TEST_EMAIL: EMAIL,
    TEST_PASSWORD: PASSWORD,
  })
    .filter(([, valor]) => !valor)
    .map(([clave]) => clave);
  if (faltantes.length > 0) {
    throw new Error(`Faltan variables de entorno para las pruebas: ${faltantes.join(', ')}`);
  }
}

export function skuUnico(prefijo) {
  const aleatorio = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefijo}-${aleatorio}`;
}

export async function irAlInicio(page) {
  await page.goto('/');
  await expect(page.locator('#login-form')).toBeVisible();
}

export async function iniciarSesion(page, email = EMAIL, password = PASSWORD) {
  await page.fill('#login-email', email);
  await page.fill('#login-password', password);
  await page.click('#login-button');
}

export async function esperarInventarioCargado(page) {
  await expect(page.locator('#app-view')).toBeVisible();
  await expect(page.locator('#inventory-panel')).not.toHaveAttribute('aria-busy', 'true', { timeout: 15_000 });
}

export async function iniciarSesionYCargar(page) {
  await irAlInicio(page);
  await iniciarSesion(page);
  await esperarInventarioCargado(page);
}

export async function cargarInventario(page) {
  await page.goto('/');
  await esperarInventarioCargado(page);
}

export async function agregarProducto(page, { nombre, sku, cantidad, minimo }) {
  await page.fill('#nombre', nombre);
  await page.fill('#sku', sku);
  await page.fill('#cantidad', String(cantidad));
  await page.fill('#minimo', String(minimo));
  await page.click('#add-button');
  // Señal de estado en lugar del texto de #feedback: el Día 6 rompió CI solo por reescribir
  // el mensaje, aunque el producto se guardaba bien.
  const tarjeta = tarjetaDe(page, sku);
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta.getByLabel('Nueva cantidad')).toHaveValue(String(cantidad));
}

export function tarjetaDe(page, sku) {
  return page.locator('.product-card', { has: page.getByText(sku, { exact: true }) });
}

export async function contarBajoMinimo(page) {
  return Number.parseInt((await page.locator('#low-stock-count').textContent()) ?? '0', 10);
}

let tokenCacheado = null;

async function tokenDePrueba(request) {
  if (tokenCacheado) return tokenCacheado;
  const respuesta = await request.post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    data: { email: EMAIL, password: PASSWORD },
    headers: { apikey: ANON_KEY },
  });
  if (!respuesta.ok()) {
    throw new Error(`El usuario de prueba no pudo autenticarse (HTTP ${respuesta.status()}).`);
  }
  tokenCacheado = (await respuesta.json()).access_token;
  return tokenCacheado;
}

export async function borrarSkus(request, skus) {
  if (skus.length === 0) return;
  const token = await tokenDePrueba(request);
  for (const sku of skus) {
    const respuesta = await request.delete(
      `${SUPABASE_URL}/rest/v1/productos?sku=eq.${encodeURIComponent(sku)}`,
      { headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` } },
    );
    if (!respuesta.ok()) {
      throw new Error(`No se pudo borrar ${sku} (HTTP ${respuesta.status()}).`);
    }
  }
}

export async function leerFila(request, sku) {
  const token = await tokenDePrueba(request);
  const respuesta = await request.get(
    `${SUPABASE_URL}/rest/v1/productos?select=sku,cantidad,minimo&sku=eq.${encodeURIComponent(sku)}`,
    { headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` } },
  );
  if (!respuesta.ok()) {
    throw new Error(`No se pudo leer ${sku} (HTTP ${respuesta.status()}).`);
  }
  const filas = await respuesta.json();
  return filas[0] ?? null;
}
