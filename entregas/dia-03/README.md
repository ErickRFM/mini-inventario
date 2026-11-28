# Mini Inventario — Día 3

- Fecha: 2026-11-27
- Repositorio: https://github.com/ErickRFM/mini-inventario
- Rama: `dia-03-web`
- Pull request: [#8](https://github.com/ErickRFM/mini-inventario/pull/8)
- Base del PR: `dia-02-planeacion`, porque `main` todavía no contiene la planeación del Día 2.
- Issues vinculados: #3, #4, #5 y #6. El issue #2 corresponde a inicio de sesión y no se cierra en esta actividad.

## Prompts clave

1. «Lee docs/requisitos.md y docs/diseno.md. Construye la primera versión de Mini Inventario. Express sirve la carpeta public/, responde /health y usa process.env.PORT o el puerto 3000. La página lista, agrega y edita productos, y marca los que tienen una cantidad por debajo del mínimo. Todo el acceso a datos va en public/productos.js y por ahora usa localStorage, porque mañana lo cambiaremos por Supabase. No agregues inicio de sesión todavía. Explica tu plan antes de editar.»
2. «Revisa solo public/productos.js y dime si algo no cumple docs/diseno.md.»
3. «Revisa los cambios de esta rama y crea con gh un pull request con un resumen claro. Vincula los issues que resuelve usando Closes #numero. No hagas merge.»

## Implementación

- `server.js` sirve la carpeta `public/`, expone `/health`, desactiva `X-Powered-By` y usa `PORT` o 3000.
- `public/productos.js` concentra validación, normalización, persistencia y consulta de productos.
- `public/app.js` renderiza el inventario y gestiona los formularios con `textContent`, errores por campo y foco accesible.
- `public/index.html` y `public/styles.css` definen una interfaz adaptable con etiquetas, mensajes de estado, foco visible y soporte para movimiento reducido.
- No se agregó inicio de sesión ni Supabase, conforme al alcance del Día 3.

## Corrección de un problema real

El primer editor de cantidad no tenía acción para cancelar. El criterio HU-04 exige poder cancelar una edición sin guardar cambios, así que se detectó el incumplimiento al contrastar la interfaz con `docs/requisitos.md`.

Se agregó un botón **Cancelar** que:

1. Restaura el valor mostrado antes de editar.
2. Borra el error de validación del editor.
3. Devuelve el foco al campo de cantidad.
4. No escribe en `localStorage`.

También se restauró el foco al campo de cantidad después de guardar correctamente.

## Comandos aprobados y rechazados

- Se aprobó `git push -u origin dia-03-web` porque publica la rama necesaria para el pull request solicitado; no fusiona ramas ni modifica `main`.
- Se rechazó incluir `.agents/` y `skills-lock.json` en el commit del Día 3 porque son recursos locales de herramientas y no forman parte de la aplicación ni de la evidencia de esta actividad.
- No se ejecutó ningún merge. El PR #8 permanece abierto.

## Contexto del agente

Esta sesión no expone un contador exacto equivalente a `/context` o `/status`. La medición disponible es cualitativa:

- **Antes:** la conversación ya había sufrido compactación automática y mezclaba varias actividades.
- **Después:** se retomó con búsquedas específicas, lectura de rangos y revisión únicamente de `public/productos.js` para comprobar el diseño.
- **Cambio observado:** la revisión se acotó al archivo solicitado y evitó volver a leer o resumir toda la conversación. No se inventa un porcentaje de contexto.

## Cómo se comprobó

| Comprobación | Resultado |
| --- | --- |
| `npm test` | 11 pruebas aprobadas, 0 fallidas |
| Pruebas de `productos.js` | 7 |
| Pruebas de `server.js` | 4 |
| `node --check server.js` | Correcto |
| `node --check public/app.js` | Correcto |
| `node --check public/productos.js` | Correcto |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| `GET /health` | `{ "status": "ok" }` |
| `GET /` | HTTP 200 con el título de la aplicación |
| Ruta desconocida | HTTP 404 |
| `.env`, `node_modules/` y `.venv/` | Excluidos por `.gitignore` |
| Archivos de secretos rastreados | Ninguno |
| Prueba manual en navegador | 3 productos, 1 stock bajo, persistencia, validación, cancelación y guardado correctos |
| Restauración de `localStorage` | Clave de prueba eliminada; inventario restaurado a 0 productos |
| Consola del navegador | 0 errores y 0 advertencias |
| Captura real | PNG de 810 × 1306, revisado visualmente |
| Rama publicada | `origin/dia-03-web` |
| Pull request | #8 abierto, sin merge |

La suite cubre normalización, SKU duplicado sin distinguir mayúsculas, campos vacíos, cantidades inválidas, actualización de existencias, regla de stock bajo y conservación de datos dañados.

## Evidencia visual

![Inventario del Día 3 con tres productos y Cemento en stock bajo](captura-inventario.png)

Captura real del navegador integrado, de 810 × 1306 píxeles. Muestra tres productos, 83 unidades totales y un producto por debajo del mínimo. SHA-256: `17D282E3C93460E2670EEFDC8DFDCEE545D2A56BF9701773E3A72D883D898887`.

## Prueba manual ejecutada

1. Se respaldó `localStorage`; la clave `mini-inventario.productos.v1` no existía antes de la prueba.
2. Se agregaron Tornillos (`D3-TORN-001`, 55/10), Cemento (`D3-CEM-002`, 8/10) y Pintura (`D3-PIN-003`, 20/5).
3. Se comprobó que solo Cemento aparece como **Stock bajo**.
4. Se recargó la página y los tres productos persistieron con sus cantidades.
5. Se envió el formulario vacío; apareció «El nombre es obligatorio.» y el campo recibió el foco y `aria-invalid`.
6. Se cambió la cantidad de Tornillos a 99 y se pulsó **Cancelar**; el valor volvió a 50 sin guardar.
7. Se cambió la cantidad de Tornillos a 55 y se pulsó **Guardar**; el total pasó a 83 y el foco volvió al editor.
8. Se eliminó la clave de prueba para restaurar el estado original y se recargó; el inventario quedó vacío.
9. La consola del navegador no reportó errores ni advertencias después de la restauración.
