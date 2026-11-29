// @ts-check
import { test, expect } from '@playwright/test';
import {
  agregarProducto,
  borrarSkus,
  cargarInventario,
  contarBajoMinimo,
  exigirEntorno,
  leerFila,
  skuUnico,
  tarjetaDe,
} from './ayuda.js';

test.beforeAll(() => exigirEntorno());

test.describe('editar la cantidad de un producto', () => {
  /** @type {string[]} */
  let skusCreados;

  test.beforeEach(() => {
    skusCreados = [];
  });

  test.afterEach(async ({ request }) => {
    await borrarSkus(request, skusCreados);
  });

  /**
   * Lee el contador de unidades totales del resumen.
   * @param {import('@playwright/test').Page} page
   */
  async function unidadesTotales(page) {
    return Number.parseInt((await page.locator('#total-units').textContent()) ?? '0', 10);
  }

  test('guarda la nueva cantidad, recalcula el stock y la persiste', async ({ page, request }) => {
    const sku = skuUnico('EDIT');
    skusCreados.push(sku);
    await cargarInventario(page);
    const bajosAntes = await contarBajoMinimo(page);

    await agregarProducto(page, { nombre: 'Taladro manual', sku, cantidad: 2, minimo: 5 });

    const tarjeta = tarjetaDe(page, sku);
    await expect(tarjeta.locator('dd').nth(1)).toHaveText('2');
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock bajo');
    const unidadesConElProducto = await unidadesTotales(page);

    const editor = tarjeta.locator('form.inline-edit');
    await expect(editor).toHaveAccessibleName('Actualizar cantidad de Taladro manual');
    await editor.locator('input[name="cantidad"]').fill('9');
    await editor.getByRole('button', { name: 'Guardar' }).click();

    await expect(page.locator('#feedback')).toHaveText('Cantidad de Taladro manual actualizada.');
    const guardada = tarjetaDe(page, sku);
    await expect(guardada.locator('dd').nth(1)).toHaveText('9');
    await expect(guardada.locator('.status-badge')).toHaveText('Stock correcto');
    await expect(guardada).not.toHaveClass(/product-card-low/);
    await expect(guardada.getByLabel('Nueva cantidad')).toHaveValue('9');
    await expect(page.locator('#low-stock-count')).toHaveText(String(bajosAntes));
    // La cantidad pasó de 2 a 9: el resumen gana 7 unidades.
    await expect(page.locator('#total-units')).toHaveText(String(unidadesConElProducto + 7));

    expect(await leerFila(request, sku)).toMatchObject({ sku, cantidad: 9, minimo: 5 });

    await cargarInventario(page);
    await expect(tarjetaDe(page, sku).locator('dd').nth(1)).toHaveText('9');
    await expect(tarjetaDe(page, sku).locator('.status-badge')).toHaveText('Stock correcto');
  });

  test('cancelar restaura la cantidad y no escribe en Supabase', async ({ page, request }) => {
    const sku = skuUnico('CANC');
    skusCreados.push(sku);
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Calibrador vernier', sku, cantidad: 7, minimo: 2 });

    const tarjeta = tarjetaDe(page, sku);
    const input = tarjeta.getByLabel('Nueva cantidad');
    await input.fill('1');
    await tarjeta.getByRole('button', { name: 'Cancelar' }).click();

    await expect(input).toHaveValue('7');
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await expect(tarjeta.locator('.inline-edit-error')).toHaveText('');
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock correcto');
    await expect(page.locator('#feedback')).toContainText('se agregó al inventario');

    expect(await leerFila(request, sku)).toMatchObject({ sku, cantidad: 7 });
  });

  test('rechaza una cantidad negativa y conserva la anterior', async ({ page, request }) => {
    const sku = skuUnico('NEGA');
    skusCreados.push(sku);
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Escuadro de carpintero', sku, cantidad: 4, minimo: 1 });

    const tarjeta = tarjetaDe(page, sku);
    await tarjeta.getByLabel('Nueva cantidad').fill('-5');
    await tarjeta.getByRole('button', { name: 'Guardar' }).click();

    await expect(tarjeta.locator('dd').nth(1)).toHaveText('4');
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock correcto');
    await expect(page.locator('#feedback')).not.toContainText('actualizada');

    expect(await leerFila(request, sku)).toMatchObject({ sku, cantidad: 4 });
  });

  test('avisa cuando el producto ya no existe al guardar', async ({ page, request }) => {
    const sku = skuUnico('BORRADO');
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Cinchuela de acero', sku, cantidad: 8, minimo: 3 });
    // Otro proceso borró la fila: el listado del navegador quedó desactualizado.
    await borrarSkus(request, [sku]);

    const tarjeta = tarjetaDe(page, sku);
    const input = tarjeta.getByLabel('Nueva cantidad');
    await input.fill('10');
    await tarjeta.getByRole('button', { name: 'Guardar' }).click();

    await expect(tarjeta.locator('.inline-edit-error')).toHaveText('El producto ya no está disponible.');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#feedback')).not.toContainText('actualizada');
  });
});
