# Día 5 — Prueba tu app con los ojos del agente

Rama: `dia-05-pruebas` (apilada sobre `dia-04-supabase`) · PR
[#10](https://github.com/ErickRFM/mini-inventario/pull/10), abierto y **sin checks**: este head no
contiene `.github/workflows/ci.yml`, que llegó el Día 6, así que nunca corrió CI.

## 1. Herramientas instaladas

| Herramienta | Cómo quedó instalada | Verificación |
| --- | --- | --- |
| `@playwright/cli` 0.1.25 | `npm install -D --save-exact` (no global) | `npx playwright-cli --help` |
| `@playwright/test` 1.65.1 | `npm install -D --save-exact` | `npx playwright --version` |
| Chromium | `npx playwright install chromium` | 16 pruebas ejecutadas |
| Skill `playwright-cli` | `npx skills add https://github.com/microsoft/playwright-cli --skill playwright-cli -a codex -y` | `.agents/skills/playwright-cli/` |
| Supabase local | `npx supabase init` + `npx supabase start` (12 contenedores Docker) | `npx supabase status` |

`.env` (ignorado por Git) guarda `SUPABASE_URL`, `SUPABASE_KEY`, `TEST_EMAIL`, `TEST_PASSWORD`, `TEST_EMAIL_B` y `TEST_PASSWORD_B`. `.env.example` documenta las cuatro primeras sin valores.

## 2. Exploración con el agente (sin corregir nada todavía)

Comandos usados: `playwright-cli open`, `resize`, `snapshot`, `fill`, `click`, `find`, `console`, `screenshot`, `eval`, `localstorage-list`, `state-save`.

Recorrido: abrir la app → iniciar sesión con el usuario de prueba → agregar `Termómetro digital` (SKU `QT-991`, cantidad 2, mínimo 5) → agregar `Cinta métrica` (SKU `EQ-404`, cantidad 4, mínimo 4) → cerrar sesión → limpiar almacenamiento y volver a entrar → medir `scrollWidth` en móvil.

| Archivo | Qué muestra |
| --- | --- |
| `01-primera-visita-mensaje-falso.png` | Primera visita (1280×800) con el mensaje «Tu sesión finalizó. Inicia sesión de nuevo.» |
| `02-inventario-stock-bajo-escritorio.png` | Producto con cantidad 2 / mínimo 5 marcado como **Stock bajo** y el conteo del resumen en 1 |
| `03-inventario-stock-bajo-movil.png` | El mismo flujo en 390×844 |
| `05-inventario-dos-productos-movil.png` | Listado con dos productos en viewport móvil |
| `06-primera-visita-corregida.png` | Primera visita después de la corrección: sin mensaje falso |
| `reporte-consola.txt` | Volcado real de `playwright-cli console` |

Hallazgos de la exploración:

1. **Funcional (elegido para corregir):** un visitante nuevo ve «Tu sesión finalizó. Inicia sesión de nuevo.» aunque nunca tuvo sesión.
2. **Consola:** `Failed to load resource: 404` en `/favicon.ico` en cada carga.
3. **Visual/contenido:** el encabezado sigue diciendo «Día 4 · Supabase». Detectado, **no corregido** en este PR para no salirme del alcance elegido.
4. **Verificado como correcto:** `cantidad = minimo` se muestra como «Stock correcto» (regla del requisito HU-05) y en 390×844 no hay scroll horizontal (`scrollWidth = innerWidth = 390`), con botones de 46 px de alto.

## 3. Problema real y corrección

**Causa:** `public/app.js` reaccionaba a `onAuthStateChange` tratando toda sesión nula como un cierre de sesión. Supabase emite el evento `INITIAL_SESSION` con sesión nula en la primera carga, por eso el mensaje aparecía sin que nadie hubiera iniciado sesión.

**Cambios:**

- `public/auth.js` — `observarSesion` ahora reenvía el nombre del evento: `callback(session, event)`.
- `public/app.js` — el estado nulo solo muestra «Tu sesión finalizó…» cuando el evento **no** es `INITIAL_SESSION`.
- `public/index.html` + `public/favicon.svg` — se declara un favicon SVG, eliminando el 404 reportado por la consola.

**Comprobación ejecutada:** con almacenamiento limpio, `playwright-cli console` pasó de `Total messages: 1 (Errors: 1)` a `Total messages: 0 (Errors: 0)`; el mensaje falso desapareció (`06-primera-visita-corregida.png`) y el cierre de sesión real sigue mostrando «Sesión cerrada correctamente.».

## 4. Pruebas permanentes

`playwright.config.js` define `webServer` (`npm start` sobre `http://127.0.0.1:3000/health`), dos proyectos (`escritorio` 1280×800 y `movil` 390×844) y `globalSetup` que autentica **una sola vez** y guarda el estado en `tests/.auth/sesion.json` (ignorado).

`tests/inventario.spec.js` — las 4 pruebas pedidas y 4 adicionales:

| # | Prueba | Cubre el pedido del Día 5 |
| --- | --- | --- |
| 1 | iniciar sesión muestra el inventario privado | iniciar sesión |
| 2 | rechaza una contraseña incorrecta | contraseña incorrecta |
| 3 | agrega un producto y lo persiste en Supabase | agregar un producto |
| 4 | marca los productos por debajo del mínimo | producto bajo el mínimo |
| 5 | la primera visita no afirma que la sesión terminó | regresión del problema corregido |
| 6 | no marca como stock bajo la cantidad igual al mínimo | borde de HU-05 |
| 7 | actualizar la cantidad quita la marca de stock bajo | edición (apartado «si terminas antes») |
| 8 | rechaza el formulario con campos vacíos | campos vacíos (apartado «si terminas antes») |

Cada prueba genera un SKU único (`skuUnico()`) y lo borra en `afterEach` mediante la API REST con el JWT del usuario de prueba, sin tocar otras filas. `leerFila()` comprueba además que el producto quedó realmente en la base.

Ejecución:

```bash
npx playwright test        # 16 pruebas (8 × escritorio + móvil)
npm test                   # 36 pruebas unitarias
```

## 5. Detección de errores

`pruebas-detectan-la-falla.txt` y `pruebas-verdes.txt` son la salida completa de los dos comandos.

1. Con copia de respaldo previa, se cambió a mano `public/productos.js`: `cantidad < minimo` → `cantidad <= minimo` (`git diff` confirmó una sola línea alterada).
2. `npx playwright test` → **2 failed, 14 passed**; fallaron exactamente las dos pruebas del borde `cantidad = minimo` (escritorio y móvil).
3. Se revirtió el archivo (`cp` de la copia) y `git diff --numstat` volvió a quedar vacío.
4. `npx playwright test` → **16 passed (24.4 s)** y `select count(*) from public.productos` devolvió **0**: las pruebas no dejan datos.

## 6. Bitácora

**Prompts clave que guiaron el trabajo** (textos de la guía del Día 5):

> Arranca la app. Usa playwright-cli para abrir http://localhost:3000, iniciar sesión con TEST_EMAIL y TEST_PASSWORD de .env sin mostrarlos, y agregar un producto con cantidad menor al mínimo. Toma capturas en 1280x800 y en 390x844, y revisa los errores de consola. Guarda las capturas en entregas/dia-05/ y reporta lo que encontraste. No corrijas nada todavía.

> Escribe pruebas de Playwright en tests/ para: iniciar sesión, rechazar una contraseña incorrecta, agregar un producto y marcar un producto bajo el mínimo. Lee TEST_EMAIL y TEST_PASSWORD del entorno. Cada prueba usa un SKU único y borra lo que creó. Configura webServer para arrancar la app. Corre las pruebas y muéstrame el resultado.

**Error o mala decisión de la IA detectada:** la primera corrida completa falló 1 de 16 pruebas (`marca los productos por debajo del mínimo`, proyecto móvil) y el stack señalaba `tests/ayuda.js:68`, dentro de la limpieza. La tentación era reintentar, pero el fallo era estructural: cada prueba pedía un token nuevo a `/auth/v1/token` y el GoTrue local aplica límite de autenticación. Se comprobó ejecutando la prueba aislada (pasaba en 2.5 s) y se corrigió la causa: autenticar una vez en `globalSetup`, reutilizar el estado de sesión y cachear el token de limpieza. La corrida bajó de 1.2 min a 15 s y quedó estable en tres ejecuciones seguidas.

Segundo error detectado: guardé `04-primera-visita-mensaje-incorrecto.png` como si fuera evidencia distinta de `01-login-escritorio.png`. `md5sum` mostró que eran el mismo archivo (la captura inicial ya mostraba el mensaje falso), así que se eliminó el duplicado y se renombró la evidencia real.

**Comando aprobado y comando rechazado:**

- Rechazado: `npm install -g @playwright/cli@latest`, que indica la guía. Se instaló como dependencia de desarrollo del proyecto en su lugar, para no modificar el equipo con CLIs globales; el ejecutable se usa con `npx playwright-cli`.
- Aprobado: `docker exec supabase_db_taller psql -U postgres -d postgres -c "delete from public.productos;"`. Es destructivo, pero antes de ejecutarlo se confirmó con `select sku, cantidad, minimo` que las 3 filas eran datos de exploración de hoy en la base **local** de Docker, no del proyecto en la nube.

**Cómo se comprobó que funciona:** consola del navegador en 0 errores, captura antes/después del mensaje, 16 pruebas de Playwright verdes dos veces, 36 pruebas unitarias verdes, y conteo de filas en PostgreSQL en 0 después de cada corrida.

## 7. Alcance y pendientes

- Todo el Día 5 se ejecutó contra **Supabase local en Docker** (`http://127.0.0.1:54321`), con la migración `20261127051450_create_productos.sql` aplicada: `relrowsecurity = true`, 4 políticas y `GRANT` solo a `authenticated`. La verificación en el proyecto Supabase de la nube sigue pendiente porque requiere tu OAuth y tus credenciales.
- Render, CI con secretos y la URL publicada corresponden a los Días 6 y 9.
