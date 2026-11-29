# Día 6 — CI verde (estado base)

Rama `dia-06-ci`, PR #11 (base `dia-05-pruebas`), commit `4790c532415cd6126ee0293a5a098ae97b92f8c1`.

## `gh pr checks 11`

```
Pruebas unitarias y E2E	pass	1m42s	https://github.com/ErickRFM/mini-inventario/actions/runs/46225341500/job/141229021605
```

## `gh run view 46225341500 --json ...`

```json
{"conclusion":"success","headSha":"4790c532415cd6126ee0293a5a098ae97b92f8c1","jobs":[{"conclusion":"success","name":"Pruebas unitarias y E2E"}],"startedAt":"2026-11-29T04:33:37Z","status":"completed","updatedAt":"2026-11-29T04:35:22Z","url":"https://github.com/ErickRFM/mini-inventario/actions/runs/46225341500","workflowName":"ci"}
```

Artefacto publicado: `playwright-report 207516 bytes`.

## Líneas del log que prueban que el stack se armó dentro del runner

```
Preparar el entorno de pruebas  Migración aplicada: /rest/v1/productos responde con la llave de servicio.
Preparar el entorno de pruebas  Usuario de prueba listo (creado).
Preparar el entorno de pruebas  Variables exportadas a GITHUB_ENV: SUPABASE_URL, SUPABASE_KEY, TEST_EMAIL, TEST_PASSWORD.
Pruebas unitarias               # pass 36
Pruebas de Playwright             16 passed (10.6s)
```

## Hallazgo de seguridad observado en este log

El runner imprimió el bloque `env:` del paso `Instalar Chromium y sus dependencias` con los
valores que `scripts/preparar-stack-ci.mjs` escribió en `GITHUB_ENV`, incluidas
`SUPABASE_KEY` y `TEST_PASSWORD` en texto plano. Con el stack local desechable el daño es
acotado (la contraseña es aleatoria por trabajo y el contenedor muere con el runner), pero si
el repositorio llega a tener los secretos de un proyecto real de Supabase, esa misma línea
filtraría credenciales verdaderas. Se corrige en un commit aparte marcando los valores con
`::add-mask::` antes de exportarlos.
