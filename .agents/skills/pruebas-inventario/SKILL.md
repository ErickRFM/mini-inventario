---
name: pruebas-inventario
description: "Escribe o revisa pruebas de Playwright para Mini Inventario (inventario, productos, SKU, cantidad, stock bajo, editar/agregar/eliminar un producto, prueba E2E o de UI en tests/). Usar SIEMPRE que se pida crear, corregir o revisar una prueba del inventario, incluso si no se menciona la palabra Playwright."
metadata:
  author: ErickRFM
  version: "1.0"
---

# Pruebas de Mini Inventario

Reglas del proyecto al escribir pruebas de Playwright. Aplícalas todas; si una choca con lo que
pide el usuario, dilo explícitamente en vez de saltártela en silencio.

## Dónde y cómo se escribe

1. **Playwright en `tests/`**, archivo `tests/<nombre>.spec.js`, importando `test` y `expect`
   desde `@playwright/test`. No crees un framework paralelo ni uses `node:test` para UI.
2. Cada `test` corre en los dos proyectos que define `playwright.config.js` (`escritorio`
   1280×800 y `movil` 390×844). Todo lo que escribas se ejecuta dos veces: no asumas viewport
   de escritorio.
3. **No modifiques archivos existentes** (`tests/ayuda.js`, `playwright.config.js`, `public/`,
   `server.js`) para que una prueba pase. Si hace falta cambiar producción, es otra tarea y se
   pide por separado.

## Credenciales y entorno

4. Las credenciales **solo** vienen del entorno. Empieza cada archivo con
   `test.beforeAll(() => exigirEntorno())` (`tests/ayuda.js`), que falla con nombre de variable
   en falta. Nunca escribas URL, llave, correo o contraseña en el `.spec`.
5. La sesión ya está resuelta por `tests/global-setup.js` + `storageState`. Para entrar al
   inventario usa `cargarInventario(page)`. Solo la suite `acceso` prueba el login desde cero.

## Datos de prueba aislados y reversibles

6. **SKU único por prueba**: `skuUnico('PREFIJO')`. Nada de SKUs fijos; dos pruebas con el mismo
   SKU se pisan entre sí y en CI comparten la base.
7. **Borra lo que creaste**: acumula los SKUs en un arreglo y llama
   `test.afterEach(async ({ request }) => borrarSkus(request, skus))`. El borrado va por la
   API REST con el token del usuario de prueba, no por UI.
8. Los contadores del resumen (`#low-stock-count`, `#total-units`) se comparan **de forma
   relativa**: captura la línea base dentro de la prueba y verifica el delta, nunca un número
   absoluto. La cuenta de prueba puede tener filas residuales de corridas anteriores.
9. Verifica la persistencia leyendo la fila con `leerFila(request, sku)`, no solo el DOM. Una
   prueba que solo mira la pantalla no distingue "se pintó" de "se guardó".

## Selectores

10. **Selecciona por rol o etiqueta**, no por posición ni por clase:
    - `page.getByRole('button', { name: 'Guardar' })`
    - `page.getByLabel('Nueva cantidad')`
    - `page.locator('form.inline-edit', { has: page.getByText(sku, { exact: true }) })`
    - Para la tarjeta de un producto usa el helper `tarjetaDe(page, sku)`.
11. Prohibido `dd.nth(1)`, `.product-card div div`, `:nth-child` o cadenas de clases que
    dependen del orden del DOM. Se rompen con cualquier reordenamiento y no dicen nada al leer.
12. Un `id` de formulario (`#nombre`, `#sku`, `#cantidad`) sí se acepta cuando es el contrato
    estable del formulario, porque `public/index.html` lo publica como parte del API interno.
    Mismo criterio para `.status-badge` y `.inline-edit-error`: son clases que el propio
    `crearEditor`/`crearTarjeta` de `public/app.js` publican como contrato visual.

## Aserciones: no atar la prueba al texto exacto

13. **No asertes la frase completa de `#feedback`.** El Día 6 se rompió CI por reescribir un
    mensaje, y el producto se guardaba bien. Aserción correcta = señal de estado:
    la insignia (`Stock bajo` / `Stock correcto`), la cantidad visible, la fila en la base.
14. Si el texto del feedback es parte esencial del caso, pon **una sola constante** en el helper
    que ya lo usa (`tests/ayuda.js`) y úsala desde todas las pruebas, para que un cambio de copy
    toque un sitio y no ocho.
15. Toda aserción de cantidad o estado va acompañada de su verificación por API cuando la
    operación escribe en Supabase.

## Cobertura mínima

16. Cada prueba nueva cubre **el caso correcto y al menos un caso de error**. Casos de error
    válidos en este proyecto: cantidad negativa o vacía, SKU duplicado, producto borrado por
    otro proceso antes de guardar, respuesta fuera de RLS.
17. Un caso de error debe comprobar que **no** hubo efecto: la fila sigue con el valor anterior
    o el `#feedback` no anuncia éxito. Probar solo que aparece un mensaje rojo no cuenta.
18. No simules un error con `page.route()` si puedes provocar el real por API (por ejemplo
    borrar la fila con `borrarSkus` y luego intentar editarla).

## Antes de entregar

19. Ejecuta **solo tu archivo**: `npx playwright test tests/<nombre>.spec.js`. No corras la
    suite completa salvo que se te pida; interfiere con otras pruebas que compartan la base.
20. Reporta el resultado real con conteos (`X passed`, `Y failed`). Si no pudiste ejecutarla,
    di por qué. Nunca declares "la prueba pasa" sin la salida del comando.
21. Si la prueba falla, no relajes la aserción para que pase: explica la causa y propone la
    corrección en el lado que corresponda (producción o prueba).

## Atajos del proyecto

| Necesito | Uso |
|---|---|
| Validar variables de entorno | `exigirEntorno()` |
| SKU único | `skuUnico('EDIT')` |
| Entrar ya autenticado | `cargarInventario(page)` |
| Crear un producto | `agregarProducto(page, { nombre, sku, cantidad, minimo })` |
| Tarjeta de un producto | `tarjetaDe(page, sku)` |
| Contar stock bajo | `contarBajoMinimo(page)` |
| Limpiar | `borrarSkus(request, skus)` |
| Leer la fila real | `leerFila(request, sku)` |
| Afirmar "no hay error de edición" | `expect(tarjeta.getByRole('alert')).toBeHidden()` — el `<p role="alert">` se oculta vacío con `.inline-edit-error:empty { display: none }`, así que `toBeEmpty()` falla con "element(s) not found". |
