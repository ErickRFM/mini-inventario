# Día 7 — Skill de pruebas y subagente revisor

Rama `dia-07-skill` · parte de `dia-06-ci` · HEAD previo a este trabajo `ebfb735` · PR
[#12](https://github.com/ErickRFM/mini-inventario/pull/12) con `Pruebas unitarias y E2E` en **pass**.

Lo que pedía el día: convertir en **skill** las reglas que se aprendieron al romper CI el Día 6,
medirla con un experimento **con skill / sin skill**, crear un **subagente revisor** llamado
`revisor-pr` que lea `git diff main` sin modificar archivos, atender un hallazgo y abrir el pull
request con la skill, el subagente y la comparación. (El enunciado completo está en
`entregas/pdf-por-dia/dia-07.pdf`.)

## 1. La skill

`.agents/skills/pruebas-inventario/SKILL.md` — 21 reglas en español, agrupadas en: dónde se
escribe, credenciales y entorno, datos aislados y reversibles, selectores, aserciones, cobertura
mínima, antes de entregar, y una tabla de atajos con los 8 helpers reales de `tests/ayuda.js`.

Las tres reglas que nacen directo del rojo del Día 6:

- **13**: no asertar la frase completa de `#feedback`; afirmar señales de estado.
- **14**: si el texto es parte del caso, una sola constante compartida, no ocho literales.
- **21**: si la prueba falla, no relajar la aserción para ponerla verde.

Descubribilidad verificada en runtime, no por lectura de archivo: la invocación
`Skill(pruebas-inventario)` respondió con el contenido de las reglas y la lista de skills
disponibles de la sesión pasó a listar
`pruebas-inventario: Escribe o revisa pruebas de Playwright para Mini Inventario…`.

## 2. Comparación con skill / sin skill

Mismo pedido para los dos agentes, mismo envoltorio neutro, única diferencia la skill:

> "Escribe una prueba de Playwright para el flujo de editar la cantidad de un producto en Mini
> Inventario. Debe comprobar que el cambio se refleja en la pantalla y que quedó guardado. Usa las
> credenciales del entorno, no inventes valores, y ejecuta la prueba antes de entregar. No modifiques
> producción (`public/`, `server.js`) ni `playwright.config.js`."

| | sin skill | con skill |
|---|---|---|
| Archivo | `entregas/dia-07/sin-skill-editar-producto.spec.js` | `tests/editar-producto.spec.js` |
| Tamaño | 5 124 B | 3 531 B (luego 4 250 B con el caso extra §5) |
| Pruebas | 4 | 2 (3 tras §5) |
| `nth(` | 4 | **0** |
| Aserciones sobre el copy exacto | 4 (`toHaveText('Cantidad de Taladro manual actualizada.')`, `toContainText('se agregó al inventario')`) | **0** (la única mención de `#feedback` es un comentario) |
| `skuUnico` / `leerFila` / `afterEach` | sí | sí |
| Caso de error | 2, simulados sin provocar el real | 1 provocado por API (borrar la fila y luego guardar → `PGRST116`), más verifies de "no hubo efecto" |
| Resultado reportado por el agente | "8 passed (14.4s)" y "24 passed (26.1s)"; confesó dos fallos propios por aritmética de contadores absolutos | "4 passed (9.2s)" |

Medición mía, independiente del informe del agente (no le creo el conteo sin correrlo):

```
$ wc -c tests/editar-producto.spec.js          → 3531
$ grep -n "nth(\|feedback" tests/editar-producto.spec.js
      50:  // Señales de estado (regla 13): insignia y cantidad visible, no el texto de #feedback.
$ npx playwright test                          → 20 passed (43.3s)
```

**Lectura honesta, incluye lo que la skill perdió.** La versión sin skill cubrió **más escenarios**
(guardar, cancelar, negativa, borrado) y la con-skill cubrió menos. La skill no hace que el agente
piense más, hace que lo que escriba sea más rígido ante cambios de copy y de DOM. Por eso el botón
"Cancelar" que solo la versión sin skill probaba quedó como hueco real — y se cerró en §5.

## 3. Subagente `revisor-pr`

Definición: `.qoder/agents/revisor-pr.md` (frontmatter con `name`, `description`, `tools`
[Read, Grep, Glob, Bash], `disallowedTools` [Write, Edit, Agent, NotebookEdit],
`permissionMode: plan`, `maxTurns`, `timeoutMins`) y cuerpo = instrucciones de revisión de
secretos, cambios sin pruebas, consultas sin filtro por usuario y aserciones frágiles.

Intente despacharlo por su nombre y el runtime lo rechazó:

```
Error: Unknown agent type: 'revisor-pr'. Available types: general-purpose, Explore, Plan, …
```

Qoder Desktop fija la lista de subagentes al iniciar la sesión y no expone `/agents reload` en la
conversación. Se corrió entonces con `general-purpose` leyendo el archivo de rol como primera
instrucción. **Limitación declarada:** queda probado el contenido del rol y su comportamiento, no
que Desktop lo enrute por nombre en una sesión ya abierta.

Prueba de que no modificó nada — `git status --porcelain` idéntico antes y después (misma suma):

```
013cd010aca5d2abfd12e30f28d7a26c   (antes)
013cd010aca5d2abfd12e30f28d7a26c   (después)
```

Resultado completo y triage archivo por archivo: `entregas/dia-07/revisor-pr-informe.md`.
Resumen: **17 hallazgos, 0 críticos, veredicto "con bloqueos"**. Lo positivo confirmado: `.env` y
`tests/.auth/sesion.json` (con JWT reales) están ignorados, `.env.example` no trae valores, la
migración sí tiene `WITH CHECK` del dueño en el `UPDATE`, no hay vistas ni `SECURITY DEFINER`, y el
servidor rechaza llaves secretas en el navegador.

## 4. Hallazgo atendido: `tests/ayuda.js:61` (ALTO)

> "[ALTO] `tests/ayuda.js:61` — sigue en el repo la aserción exacta que rompió CI en el Día 6, y la
> skill nueva del propio PR la prohíbe."

Tenía razón: entregar una regla que el único helper que corre en CI violaba. Se cambió la aserción
de copy por señales de estado:

```js
await page.click('#add-button');
// Señal de estado en lugar del texto de #feedback: el Día 6 rompió CI solo por reescribir
// el mensaje, aunque el producto se guardaba bien.
const tarjeta = tarjetaDe(page, sku);
await expect(tarjeta).toBeVisible();
await expect(tarjeta.getByLabel('Nueva cantidad')).toHaveValue(String(cantidad));
```

Los tres experimentos (con `cp` de respaldo y `git diff --numstat` para probar que producción volvió
a estar idéntica):

| # | Estado del código | Suite | Resultado |
|---|---|---|---|
| 1 | helper nuevo, producción intacta | completa | **20 passed (43.3s)** |
| 2 | `public/app.js:398` con el copy cambiado (la mutación del Día 6) | `--project=escritorio` | **10 passed (22.3s)** y **30 passed (59.0s)** con `--repeat-each=3` |
| 3 | `public/app.js:396` `await renderizar();` eliminado, **copy intacto** | 2 specs, escritorio | **7 failed / 4 passed (1.5m)**, 14 trazas apuntando a `tests/ayuda.js:64` |

El 2 es el punto del día: la fragilidad que costó un rojo en el Día 6 ya no rompe nada. El 3 es la
prueba de que la aserción nueva no quedó a ciegas: detecta una rotura real de comportamiento que el
literal del mensaje habría aprobado.

## 5. Segundo hallazgo atendido: "Cancelar" sin prueba (MEDIO)

Se agregó el caso a `tests/editar-producto.spec.js:64`. Dos iteraciones fallidas antes del verde, y
las dos fueron error mío sobre el contrato del DOM, no del producto:

1. `expect(tarjeta.getByRole('alert')).toBeEmpty()` → `element(s) not found`.
2. `toHaveText('')` → otra vez `element(s) not found`.

Causa real: `public/styles.css:560` tiene `.inline-edit-error:empty { display: none }`, así que el
`<p role="alert">` no existe en el árbol de accesibilidad mientras no hay error. Aserción correcta:
`toBeHidden()`. La lección quedó dentro de la skill (regla 12 ampliada + fila nueva en la tabla de
atajos), que es el mecanismo que este día se pretendía entrenar.

Salida cruda de esa etapa roja: `entregas/dia-07/pruebas-ciego-app.txt` (11 casos, **4 passed /
7 failed**, los siete con `expect(locator).toBeVisible() failed` o `element(s) not found`, incluido
`cancelar restaura la cantidad sin escribir en Supabase`). Su contraparte verde está en
`entregas/dia-07/pruebas-verdes.txt` (22 casos, 22 passed).

## 6. Estado final verificado

```
$ npx playwright test      → 22 passed (22.3s)   (tests/inventario + tests/editar-producto, 2 proyectos)
$ npm test                 → fail 0
$ git diff --numstat public/app.js → vacío (producción idéntica a HEAD)
```

En el flujo de CI, sobre un stack de Supabase desechable (run `46230127731`, intento 1,
`Pruebas unitarias y E2E` → **pass** en 1m49s):

```
✓  1 [escritorio] › tests/editar-producto.spec.js:28 › guarda una nueva cantidad y la refleja…
✓  2 [escritorio] › tests/editar-producto.spec.js:64 › cancelar restaura la cantidad sin escribir…
✓  3 [escritorio] › tests/editar-producto.spec.js:87 › no guarda si otro proceso borró el producto…
22 passed (13.1s)
```

Mismos 22 en local y en CI, y las 6 pruebas nuevas corren en una base limpia: el helper sin copy
no depende de datos residuales. Extracto del log: `entregas/dia-07/ci.log` (8 líneas, sin patrones
de credencial).

## 7. Flakiness del entorno (no es del código)

Mientras corría el experimento 2 aparecieron dos fallos que no venían del copy:

```
Error: apiRequestContext.delete: read ECONNRESET      (afterEach → borrarSkus)
TypeError: fetch failed  [cause]: Error: read ECONNRESET (global-setup → login)
```

Sonda directa al stack local, mismo minuto: **1 de 15 logins devolvió `ECONNRESET`** y la segunda
sonda quedó **20 de 20 OK, 0 lentos**. Hay ~14 contenedores de otros proyectos corriendo en la misma
Docker (`manecomb-*`, `runner-*`) y `workers: 1`. Conclusión: la máquina, no la prueba. Los dos
fallos quedaron documentados en lugar de "reintentar hasta que salga verde".

## 8. Comandos: uno aprobado, uno rechazado

- **Aprobado y ejecutado:** `cp "$TEMP/app.js.bak" public/app.js` para deshacer cada mutación y
  `git diff --numstat public/app.js` vacío como prueba de restauración exacta.
- **Rechazado:** `git add -A`. El revisor contó ~50 archivos de terceros bajo
  `.agents/skills/{supabase,playwright-cli,supabase-postgres-best-practices}`, más `skills-lock.json`
  y los PDFs; nada de eso es entrega del Día 7. El commit enumera rutas explícitas.
- **Rechazado (pendiente para Erick):** `gh run delete` de los runs `46224978877`, `46225341500`,
  `46226048077` y `46226596790`, cuyos logs conservan la llave y la contraseña anteriores al
  enmascarado. Borrar historial de un repo público es irreversible y no me corresponde.

## 9. Pendientes y limitaciones

| Item | Estado |
|---|---|
| Secretos en `.github/workflows/ci.yml` vía `test-results/` (trazas) | pendiente; no hay trace real que lo confirme todavía. Se corrige con `retention-days` junto al Día 8. |
| Prueba de aislamiento entre dos usuarios (ALTO) | bloqueado en el proyecto nube (tareas #17/#19/#20). |
| `dd.nth(1)` y copys en `tests/inventario.spec.js` | intocable en este PR: la regla 3 de la skill prohíbe editar specs existentes para poner verde, y mezclarlo ensuciaría la comparación del día. Queda anotado en el cuerpo del pull request. |
| Sonda de CI con llave de servicio | se cambia cuando exista la segunda cuenta (Día 8). |
| "Conversación limpia" del experimento | aproximada con subagentes de contexto nuevo, no con sesiones de Desktop recién iniciadas. |
| Conteos de la versión sin skill | son los que reportó ese agente; el archivo quedó como evidencia cruda y no es ejecutable desde `entregas/` (importa `./ayuda.js`). Para correrlo: copiarlo a `tests/` con otro nombre y dejar el import como está. |
