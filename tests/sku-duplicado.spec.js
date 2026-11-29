// @ts-check
import { test, expect } from '@playwright/test';
import { exigirEntorno, skuUnico, borrarSkus, leerFila, cargarInventario, EMAIL, PASSWORD } from './ayuda.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const ANON_KEY = process.env.SUPABASE_KEY;

// Issue #15: la base acepta dos filas cuyo SKU solo difiere en espacios al final, y la app los pinta
// identicos porque recorta al leer. La proteccion tiene que estar en la base, no solo en el cliente.

let tokenCacheado = '';

async function token(request) {
  if (tokenCacheado) return tokenCacheado;
  const respuesta = await request.post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    data: { email: EMAIL, password: PASSWORD },
    headers: { apikey: ANON_KEY },
  });
  expect(respuesta.ok(), `el usuario de prueba no autentico (HTTP ${respuesta.status()})`).toBe(true);
  tokenCacheado = (await respuesta.json()).access_token;
  return tokenCacheado;
}

async function insertar(request, sku, nombre, cantidad = 1) {
  const respuesta = await request.post(`${SUPABASE_URL}/rest/v1/productos`, {
    data: { nombre, sku, cantidad, minimo: 2 },
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${await token(request)}`, Prefer: 'return=minimal' },
  });
  const cuerpo = respuesta.status() >= 400 ? await respuesta.json() : {};
  return { estado: respuesta.status(), codigo: cuerpo.code, mensaje: cuerpo.message };
}

async function contarPorSkuRecortado(request, sku) {
  const respuesta = await request.get(
    `${SUPABASE_URL}/rest/v1/productos?select=id,sku&sku=like.${encodeURIComponent(sku)}*`,
    { headers: { apikey: ANON_KEY, Authorization: `Bearer ${await token(request)}` } },
  );
  expect(respuesta.ok()).toBe(true);
  return (await respuesta.json()).filter((fila) => fila.sku.trim() === sku);
}

test.beforeAll(() => exigirEntorno());

test('la base rechaza un SKU duplicado que solo difiere en espacios', async ({ request }) => {
  const sku = skuUnico('D15ESP');
  const skus = [sku];
  try {
    const limpio = await insertar(request, sku, 'Sonda base');
    expect(limpio.estado, `no se pudo sembrar la fila limpia: ${limpio.mensaje}`).toBe(201);
    skus.push(sku + ' ');

    const conEspacio = await insertar(request, `${sku} `, 'Sonda con espacio');
    expect(
      conEspacio.codigo,
      `la base acepto '${sku} ' (HTTP ${conEspacio.estado}) en lugar de rechazarlo`,
    ).toBe('23514');

    const filas = await contarPorSkuRecortado(request, sku);
    expect(filas.map((f) => f.sku), 'quedan dos filas que el usuario lee como el mismo SKU').toEqual([sku]);
  } finally {
    await borrarSkus(request, skus);
  }
});

test('el rechazo no modifica la fila que ya existia', async ({ request }) => {
  const sku = skuUnico('D15NOEF');
  try {
    await insertar(request, sku, 'Sonda intacta', 7);
    const intento = await insertar(request, `${sku}  `, 'Sonda duplicada', 99);
    expect(intento.estado, `el duplicado se acepto: ${JSON.stringify(intento)}`).toBe(400);

    const fila = await leerFila(request, sku);
    expect(fila, 'la fila original desaparecio').not.toBeNull();
    expect(fila.cantidad, 'el intento rechazado altero la cantidad original').toBe(7);

    const duplicado = await request.get(
      `${SUPABASE_URL}/rest/v1/productos?select=cantidad&sku=eq.${encodeURIComponent(`${sku}  `)}`,
      { headers: { apikey: ANON_KEY, Authorization: `Bearer ${await token(request)}` } },
    );
    expect(await duplicado.json(), 'el duplicado quedo guardado a pesar del rechazo').toEqual([]);
  } finally {
    await borrarSkus(request, [sku]);
  }
});

test('el formulario web sigue recortando el SKU antes de guardarlo', async ({ page, request }) => {
  const sku = skuUnico('D15WEB');
  try {
    await cargarInventario(page);
    const base = Number(await page.locator('#total-products').textContent());

    await page.fill('#nombre', 'Sonda desde web');
    await page.fill('#sku', `  ${sku.toLowerCase()}  `);
    await page.fill('#cantidad', '4');
    await page.fill('#minimo', '2');
    await page.click('#add-button');

    const tarjeta = page.locator('.product-card', { has: page.getByText(sku, { exact: true }) });
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.getByLabel('Nueva cantidad')).toHaveValue('4');
    await expect(page.locator('#total-products')).toHaveText(String(base + 1));

    const fila = await leerFila(request, sku);
    expect(fila, 'la web no guardo la fila recortada').not.toBeNull();
  } finally {
    await borrarSkus(request, [sku]);
  }
});

test.afterEach(async ({ request }) => {
  const sobrantes = await request.get(
    `${SUPABASE_URL}/rest/v1/productos?select=sku&sku=like.D15*`,
    { headers: { apikey: ANON_KEY, Authorization: `Bearer ${await token(request)}` } },
  );
  if (sobrantes.ok()) {
    const filas = await sobrantes.json();
    for (const fila of filas) {
      await request.delete(
        `${SUPABASE_URL}/rest/v1/productos?sku=eq.${encodeURIComponent(fila.sku)}`,
        { headers: { apikey: ANON_KEY, Authorization: `Bearer ${await token(request)}` } },
      );
    }
  }
});
