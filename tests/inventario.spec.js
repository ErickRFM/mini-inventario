// @ts-check
import { test, expect } from '@playwright/test';
import {
  agregarProducto,
  borrarSkus,
  cargarInventario,
  contarBajoMinimo,
  EMAIL,
  exigirEntorno,
  iniciarSesion,
  irAlInicio,
  tarjetaDe,
  leerFila,
  skuUnico,
} from './ayuda.js';

test.beforeAll(() => exigirEntorno());

test.describe('acceso', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('la primera visita no afirma que la sesión terminó', async ({ page }) => {
    await irAlInicio(page);
    await expect(page.locator('#auth-feedback')).toBeHidden();
    await expect(page.locator('#auth-view')).not.toContainText('Tu sesión finalizó');
  });

  test('iniciar sesión muestra el inventario privado', async ({ page }) => {
    await irAlInicio(page);
    await iniciarSesion(page);
    await expect(page.locator('#app-view')).toBeVisible();
    await expect(page.locator('#user-email')).toHaveText(EMAIL);
    await expect(page.locator('#auth-view')).toBeHidden();
  });

  test('rechaza una contraseña incorrecta', async ({ page }) => {
    await irAlInicio(page);
    await iniciarSesion(page, EMAIL, 'contraseña-incorrecta-9');
    await expect(page.locator('#auth-feedback')).toHaveText('Correo o contraseña incorrectos.');
    await expect(page.locator('#login-password')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#app-view')).toBeHidden();
  });
});

test.describe('inventario', () => {
  /** @type {string[]} */
  let skusCreados;

  test.beforeEach(() => {
    skusCreados = [];
  });

  test.afterEach(async ({ request }) => {
    await borrarSkus(request, skusCreados);
  });

  test('agrega un producto y lo persiste en Supabase', async ({ page, request }) => {
    const sku = skuUnico('AG');
    skusCreados.push(sku);
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Telemetro láser', sku, cantidad: 12, minimo: 3 });

    const tarjeta = tarjetaDe(page, sku);
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.getByRole('heading', { name: 'Telemetro láser' })).toBeVisible();
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock correcto');

    const fila = await leerFila(request, sku);
    expect(fila).toMatchObject({ sku, cantidad: 12, minimo: 3 });
  });

  test('marca los productos por debajo del mínimo', async ({ page }) => {
    const sku = skuUnico('BAJO');
    skusCreados.push(sku);
    await cargarInventario(page);
    const antes = await contarBajoMinimo(page);

    await agregarProducto(page, { nombre: 'Cinta métrica', sku, cantidad: 2, minimo: 5 });

    const tarjeta = tarjetaDe(page, sku);
    await expect(tarjeta).toHaveClass(/product-card-low/);
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock bajo');
    await expect(page.locator('#low-stock-count')).toHaveText(String(antes + 1));
  });

  test('no marca como stock bajo la cantidad igual al mínimo', async ({ page }) => {
    const sku = skuUnico('IGUAL');
    skusCreados.push(sku);
    await cargarInventario(page);
    const antes = await contarBajoMinimo(page);

    await agregarProducto(page, { nombre: 'Nivel de burbuja', sku, cantidad: 5, minimo: 5 });

    const tarjeta = tarjetaDe(page, sku);
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock correcto');
    await expect(tarjeta).not.toHaveClass(/product-card-low/);
    await expect(page.locator('#low-stock-count')).toHaveText(String(antes));
  });

  test('actualizar la cantidad quita la marca de stock bajo', async ({ page }) => {
    const sku = skuUnico('EDIT');
    skusCreados.push(sku);
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Lámpara de taller', sku, cantidad: 1, minimo: 4 });

    const tarjeta = tarjetaDe(page, sku);
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock bajo');

    await tarjeta.locator('input[name="cantidad"]').fill('9');
    await tarjeta.getByRole('button', { name: 'Guardar' }).click();

    const actualizada = tarjetaDe(page, sku);
    await expect(actualizada.locator('.status-badge')).toHaveText('Stock correcto');
    await expect(actualizada.locator('dd').nth(1)).toHaveText('9');
  });

  test('rechaza el formulario con campos vacíos', async ({ page }) => {
    await cargarInventario(page);
    const antes = await page.locator('#total-products').textContent();

    await page.click('#add-button');

    await expect(page.locator('#form-error')).toBeVisible();
    await expect(page.locator('#nombre')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#nombre-error')).toHaveText('El nombre es obligatorio.');
    await expect(page.locator('#total-products')).toHaveText(antes);
  });
});
