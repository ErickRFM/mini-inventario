# Día 6 — Pruebas automáticas en GitHub Actions

Pull request: <https://github.com/ErickRFM/mini-inventario/pull/11>
Rama: `dia-06-ci` (base `dia-05-pruebas`) · Commit final: `0da9289`

## 1. Qué quedó funcionando

| Pieza | Archivo | Estado |
|---|---|---|
| Flujo de CI en cada pull request hacia `main` (y hacia las ramas `dia-*`) | `.github/workflows/ci.yml` | verificado con 5 ejecuciones reales |
| Stack de Supabase desechable dentro del runner | `scripts/preparar-stack-ci.mjs` | verificado: migración + usuario de prueba creados en el runner |
| Reporte de Playwright como artefacto | paso `Subir el reporte de Playwright` | verificado: `playwright-report` ≈ 207 KB por run |
| Pruebas | `npm test` (36 unitarias) + `npx playwright test` (16 E2E) | `# pass 36 / # fail 0` y `16 passed` |

El workflow no contiene secretos escritos: los valores llegan por `secrets.*` renombrados a
`CI_*` dentro de un solo paso, y el script los exporta a `GITHUB_ENV`.

## 2. Prompt clave usado (el del día)

> Crea .github/workflows/ci.yml para que en cada pull request hacia main se ejecute en
> ubuntu-latest con Node 22: npm ci, instalación de Chromium con sus dependencias y las
> pruebas de Playwright. Pasa como variables de entorno los secretos SUPABASE_URL,
> SUPABASE_KEY, TEST_EMAIL y TEST_PASSWORD. Sube el reporte de Playwright como artefacto.
> Después abre un pull request con gh.

Y para el ciclo rojo→verde, sin dar pistas:

> Las verificaciones de este pull request fallaron. Usa gh pr checks, gh run list y
> gh run view con --log-failed para encontrar la causa. Explícamela antes de corregir.
> Cuando la apruebe, corrige, sube el cambio y comprueba que todo pase.

## 3. Rojo y verde en el mismo PR

| # | Run | Commit | Resultado | Qué probó |
|---|---|---|---|---|
| 1 | `46224978877` | `0f765e4` | success | CI corre, pero el paso del artefacto avisó `No files were found` |
| 2 | `46225341500` | `4790c53` | success | verde base con artefacto real (207,516 bytes) → `01-ci-verde-run.png` |
| 3 | `46226048077` | `1293bf5` | **failure** | rojo provocado (8 failed / 8 passed) → `02-ci-rojo-run.png` |
| 4 | `46226596790` | `2e3d821` | attempt 1 failure, **attempt 2 success** | falla de infraestructura del runner y su re-ejecución → `03-ci-verde-tras-correccion.png` |
| 5 | `46226830888` | `0da9289` | success | verde con la contraseña ya ocultada en el log |

Detalle del rojo y su diagnóstico: [`evidencia-ci-rojo.md`](evidencia-ci-rojo.md).
Evidencia del verde base: [`evidencia-ci-verde.md`](evidencia-ci-verde.md).

## 4. La causa de la falla, con mis palabras

Rompí una sola línea de `public/app.js`: el mensaje que se muestra al dar de alta un producto
dejó de decir "se agregó al inventario". Las 36 pruebas unitarias siguieron verdes y las
pruebas de acceso también, porque la lógica de datos y el login no tocaron nada. Fallaron
exactamente las 8 pruebas que pasan por el helper `agregarProducto` (`tests/ayuda.js:61`), en
los dos proyectos (escritorio y móvil), y el log del runner mostraba el valor real del
elemento: `"Telemetro láser quedó registrado en la tabla."`.

O sea: el producto sí se creaba y sí se guardaba en Supabase; lo que se rompió fue el **texto
que la prueba usa como contrato de interfaz**. Es el tipo de regresión que una prueba
unitaria no ve y una E2E atrapa. Lo reproduje en local antes de subirlo (8 failed / 8 passed)
para no depender de GitHub para descubrirlo.

## 5. Un error mío (de la IA) y cómo lo detecté

**Error:** en el primer run dejé un pipeline que salía en verde pero **no entregaba nada**. El
paso `Subir el reporte de Playwright` terminó con `##[warning] No files were found with the
provided path: playwright-report/` porque el reporter `html` solo estaba activo fuera de CI.
Si hubiera reportado "artefacto publicado" leyendo solo `conclusion: success`, la entrega
estaría incompleta y el rubric roto.

**Cómo lo detecté:** no me quedé en el check verde — pedí el log completo y la lista real de
artefactos:

```
gh run view 46224978877 --log | grep "No files were found"
gh api repos/ErickRFM/mini-inventario/actions/runs/46224978877/artifacts   # 0 artefactos
```

**Corrección:** reporter `html` activo en CI, `path` con `playwright-report/` y `test-results/`,
y `if-no-files-found: error` para que este mismo caso no pueda volver a pasar de verde.
Después lo comprobé corriendo `CI=1 npx playwright test` en local (sin `.env`) para asegurar
que el archivo existía antes de subir.

**Segundo hallazgo, este de seguridad:** el log del run verde imprimía el bloque `env:` con
`TEST_PASSWORD: Ci-…` y `SUPABASE_KEY: sb_publishable_…` en texto plano, porque el runner
replica lo que un paso anterior escribió en `GITHUB_ENV`. Con el stack desechable el riesgo es
bajo, pero si el repo llega a usar secretos de un proyecto real, ahí se filtrarían. Lo corregí
en `0da9289` emitiendo `::add-mask::` antes de exportar; el run 5 ya muestra
`TEST_PASSWORD: ***` y `SUPABASE_KEY: ***`, y `grep -c "TEST_PASSWORD: Ci-"` sobre el log da 0.

## 6. Un comando que aprobé y uno que rechacé

**Aprobado — `gh run rerun 46226596790 --failed`.** El run del commit que restaura el mensaje
falló, pero en el paso `Preparar el entorno de pruebas`, con
`Error response from daemon: error from registry: Data limit exceeded` y luego
`failed to bind host port 0.0.0.0:54322/tcp: address already in use`. No toqué código: re-ejecuté
**el mismo commit** para separar "regresión real" de "runner malo". Attempt 2 dio success con
`# pass 36 / # fail 0` y `16 passed (9.0s)`, así que la causa era infraestructura transitoria de
GitHub, no el repo. Aprobé este comando porque es no destructivo y no cambia el estado del
repositorio.

**Rechazado — "arreglar" el rojo cambiando la aserción.** La tentación era editar
`tests/ayuda.js:61` para que esperara el texto nuevo; eso habría silenciado el contrato de UI
en vez de repararlo, que es justo lo que una prueba existe para impedir. En su lugar revirtí el
mensaje (`2e3d821`).

**Rechazado también — `supabase db reset` / borrar contenedores para "limpiar" el estado.** El
mismo Docker de la laptop tiene proyectos de otros talleres corriendo; reiniciar la base local
borraría datos ajenos. En vez de eso dejé que la limpieza la hicieran los propios tests y usé
el stack desechable del runner para la prueba de CI.

**No ejecutado — `gh secret set` (4 comandos) y el merge del PR.** Son pasos tuyos: los secretos
los escribes tú y la regla que sigue en pie es "no fusionar sin CI verde y sin tu aprobación".
Hoy `gh secret list` y `gh variable list` en el repo siguen vacíos, así que el criterio
"Secretos están en GitHub" es el único del rubric que aún no se puede marcar.

## 7. Cómo comprobé que funciona

1. `gh pr checks 11` → `pass 2m13s` contra `0da9289` (y `fail 4m32s` contra `1293bf5`).
2. `gh run view <id> --log` → líneas `Migración aplicada`, `Usuario de prueba listo (creado)`,
   `# pass 36`, `16 passed (10.0s)`.
3. `gh api …/artifacts` → `playwright-report 207516 bytes` (run 2) y `207338 bytes` (run 5).
4. Reproducción local del rojo antes de subirlo: `npx playwright test` → 8 failed / 8 passed.
5. Prueba del arreglo de enmascarado en local con `GITHUB_ENV` simulado: 2 líneas
   `::add-mask::` y las 4 claves exportadas, sin imprimir valores.

## 8. Pendientes reales del día

- Escribir los 4 secretos en GitHub (`gh secret set SUPABASE_URL`, `SUPABASE_KEY`, `TEST_EMAIL`,
  `TEST_PASSWORD`) y verificar que el run use la rama de secretos del script en vez del stack
  local. Con los secretos puestos, el script los detecta por los alias `CI_*` y no arranca Docker.
- Merge del PR #11, con CI verde y tu aprobación explícita.
- "Si terminas antes": proteger `main` para exigir la verificación. Se puede hacer con
  `gh api -X PUT repos/ErickRFM/mini-inventario/branches/main/protection …`; lo dejo sin ejecutar
  porque cambia el estado compartido del repositorio y necesito tu OK.

## Capturas

- `01-ci-verde-run.png` — run 2, verde base (Success, 1m 45s, 1 artefacto).
- `02-ci-rojo-run.png` — run 3, rojo provocado (Failure, 4m 35s, 10 errores en Anotaciones).
- `03-ci-verde-tras-correccion.png` — run 4 attempt 2, verde tras la corrección (Success, 1m 35s).
