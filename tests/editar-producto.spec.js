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

test.describe('editar producto', () => {
  /** @type {string[]} */
  let skus;

  test.beforeEach(() => {
    skus = [];
  });

  test.afterEach(async ({ request }) => {
    await borrarSkus(request, skus);
  });

  test('guarda una nueva cantidad y la refleja en la tarjeta, el resumen y Supabase', async ({
    page,
    request,
  }) => {
    const sku = skuUnico('EDIT');
    skus.push(sku);
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Escuadro de carpintero', sku, cantidad: 1, minimo: 4 });

    const tarjeta = tarjetaDe(page, sku);
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock bajo');

    // Base relativa del resumen antes de editar (regla 8): nunca números absolutos.
    const bajoAntes = await contarBajoMinimo(page);
    const unidadesAntes = Number.parseInt(
      (await page.locator('#total-units').textContent()) ?? '0',
      10,
    );

    await tarjeta.getByLabel('Nueva cantidad').fill('7');
    await tarjeta.getByRole('button', { name: 'Guardar' }).click();

    // Señales de estado (regla 13): insignia y cantidad visible, no el texto de #feedback.
    const actualizada = tarjetaDe(page, sku);
    await expect(actualizada.locator('.status-badge')).toHaveText('Stock correcto');
    await expect(actualizada.getByLabel('Nueva cantidad')).toHaveValue('7');

    // Deltas del resumen: de bajo a correcto (-1) y de 1 a 7 unidades (+6).
    await expect(page.locator('#low-stock-count')).toHaveText(String(bajoAntes - 1));
    await expect(page.locator('#total-units')).toHaveText(String(unidadesAntes + 6));

    // Persistencia real en la base, no solo lo pintado (reglas 9 y 15).
    const fila = await leerFila(request, sku);
    expect(fila).toMatchObject({ sku, cantidad: 7, minimo: 4 });
  });

  test('cancelar restaura la cantidad sin escribir en Supabase', async ({ page, request }) => {
    const sku = skuUnico('CANC');
    skus.push(sku);
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Gubia de cincelar', sku, cantidad: 7, minimo: 3 });

    const tarjeta = tarjetaDe(page, sku);
    const unidades = await page.locator('#total-units').textContent();

    await tarjeta.getByLabel('Nueva cantidad').fill('999');
    await tarjeta.getByRole('button', { name: 'Cancelar' }).click();

    // Estado, no copy: el editor vuelve al valor de la fila y el resumen no se mueve.
    // El <p role="alert"> se oculta con `.inline-edit-error:empty { display: none }`
    // (public/styles.css:560), así que "sin error" se afirma como no visible.
    await expect(tarjeta.getByLabel('Nueva cantidad')).toHaveValue('7');
    await expect(tarjeta.getByRole('alert')).toBeHidden();
    await expect(page.locator('#total-units')).toHaveText(unidades ?? '');

    const fila = await leerFila(request, sku);
    expect(fila).toMatchObject({ sku, cantidad: 7, minimo: 3 });
  });

  test('no guarda si otro proceso borró el producto: avisa en la fila y no hay efecto', async ({
    page,
    request,
  }) => {
    const sku = skuUnico('BORRADO');
    skus.push(sku);
    await cargarInventario(page);
    await agregarProducto(page, { nombre: 'Formón de madera', sku, cantidad: 2, minimo: 3 });

    const tarjeta = tarjetaDe(page, sku);
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock bajo');
    const productosEnPantalla = await page.locator('#total-products').textContent();

    // Error real por API, sin page.route() (regla 18): la fila desaparece antes de guardar.
    await borrarSkus(request, [sku]);

    await tarjeta.getByLabel('Nueva cantidad').fill('9');
    await tarjeta.getByRole('button', { name: 'Guardar' }).click();

    await expect(tarjeta.getByLabel('Nueva cantidad')).toHaveAttribute('aria-invalid', 'true');
    await expect(tarjeta.getByRole('alert')).not.toBeEmpty();

    // Sin efecto (regla 17): el guardado no re-renderizó la lista, la tarjeta sigue intacta
    // y en la base el producto continúa inexistente (no se creó una fila nueva).
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.getByLabel('Nueva cantidad')).toHaveValue('9');
    await expect(tarjeta.locator('.status-badge')).toHaveText('Stock bajo');
    await expect(page.locator('#total-products')).toHaveText(productosEnPantalla ?? '');
    const fila = await leerFila(request, sku);
    expect(fila).toBeNull();
  });
});
