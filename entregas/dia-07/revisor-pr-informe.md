# Informe del subagente `revisor-pr` — rama `dia-07-skill`

Fecha: 2026-11-28. Base comparada: `main`. HEAD al momento de la revisión: `ebfb735`.

## Cómo se ejecutó

El archivo de rol es `.qoder/agents/revisor-pr.md`. El intente despachar por su nombre y el
runtime respondió:

```
Error: Unknown agent type: 'revisor-pr'. Available types: general-purpose, Explore, Plan,
gitlab:gitlab-assistant, vercel:ai-architect, vercel:deployment-expert, vercel:performance-optimizer
```

Es decir: Qoder Desktop fija la lista de subagentes al iniciar la sesión y no expone el comando
`/agents reload` en la conversación, así que el agente nuevo no quedó despachable en esta sesión.
Se ejecutó entonces con `general-purpose` y la orden literal de leer `.qoder/agents/revisor-pr.md`
y adoptar su límite duro, sus categorías y su formato. La definición del rol es la que se entrega;
la canalización usó el tipo genérico.

Prueba de que no tocó nada (misma salida antes y después):

```
$ git status --porcelain=v1 | sort
?? .agents/
?? .qoder/
?? entregas/dia-07/
?? entregas/estado-mini-inventario.pdf
?? entregas/pdf-por-dia/
?? skills-lock.json
?? tests/editar-producto.spec.js
```

Ambas pasadas coinciden byte a byte (`md5sum` de la lista: `013cd010aca5d2abfd12e30f28d7a26c`).
El cambio posterior en `tests/ayuda.js` lo hice yo, después del informe, no el revisor.

## Informe textual (copiado del resultado del subagente)

**Revisé 40 archivos, 17 hallazgos, veredicto: con bloqueos.**

Sin hallazgos **CRÍTICO**: no hay ninguna credencial real escrita en el diff ni en los archivos
sin rastrear.

Nota del revisor: `git log --oneline main..HEAD` termina en `ebfb735`, así que el Día 7 aún no
tiene commit; revisó igual los archivos sin rastrear con la misma severidad.

### Secretos filtrados

- **[ALTO] `.github/workflows/ci.yml:53`** — el artefacto sube `test-results/`, que con trazas
  activas guarda credenciales de red en texto claro.
  Evidencia: `ci.yml:53 test-results/`, `ci.yml:55 retention-days: 7`,
  `playwright.config.js:30 trace: 'retain-on-failure'`,
  `tests/ayuda.js:76-78` (POST con email + contraseña y `apikey`).
  Corrección propuesta: quitar `test-results/` del `path:` del artifact o desactivar
  snapshots en la traza. **No verificado en un trace real** (localmente `test-results` sale vacío).
- **[MEDIO] `entregas/dia-06/evidencia-ci-verde.md:29-37`** — la entrega enlaza runs cuyo log
  conserva llave y contraseña en texto plano; el enmascarado (`0da9289`) llegó tarde.
  Corrección propuesta: borrar/expirar los runs `46224978877`, `46225341500`, `46226048077`,
  `46226596790` y no usar el log del run 2 como evidencia permanente.
- **[BAJO] `scripts/preparar-stack-ci.mjs:48`** — el secreto viaja por stdout para que el runner
  lo enmascare; solo protege la coincidencia exacta.
- **[BAJO] `entregas/dia-05/02-inventario-stock-bajo-escritorio.png`** — muestra el correo de
  prueba en pantalla (dominio `.test`, sin contraseña). Confiesa haber mirado solo 3 de 6 PNG.
- **[BAJO] `entregas/pdf-por-dia/*.pdf`** — grep de patrones de llave no coincide, pero el texto
  de un PDF va comprimido y `pdftotext` no estaba entre sus comandos permitidos: **no verificado**.
  Advierte además que `git add -A` arrastraría los ~50 archivos de terceros bajo `.agents/skills/`.
- Confirmado positivo: `.env.example` sin valores; `.env` y `tests/.auth/sesion.json` (con JWT
  completos) existen en disco pero están ignorados por `.gitignore` y no entran al PR.

### Cambios sin pruebas

- **[ALTO] `supabase/migrations/20261127051450_create_productos.sql:22-41`** — las cuatro
  políticas RLS no las cubre ninguna prueba automatizada; el aislamiento entre dos usuarios sigue
  sin probarse. `.env.example` ni siquiera publica `TEST_EMAIL_B`/`TEST_PASSWORD_B`.
- **[MEDIO] `public/app.js:191-196`** — el botón "Cancelar" del editor en línea no lo ejercita
  nada que corra en CI.
- **[MEDIO] `public/app.js:376-385` y `432-438`** — cerrar sesión y el manejador de cambio de
  sesión no tienen prueba.
- **[MEDIO] `public/productos.js:66-78`** — cuatro ramas de `traducirErrorSupabase` y una de
  `actualizarCantidad` nunca se ejercitan (el test solo cubre 23505, 42501 y PGRST116).
- **[MEDIO] `scripts/preparar-stack-ci.mjs:14-38`** — `ocultar()`, la última barrera contra una
  filtración de secretos, no tiene ninguna prueba.
- **[BAJO] `server.js:39-44` y `19-26`** — escapado U+2028/U+2029 y claves malformadas sin test.
- **[BAJO] `entregas/dia-07/`** — el día no tenía README de entrega, a diferencia del Día 2 al 6.

### Consultas sin protección por usuario

- **[MEDIO] `scripts/preparar-stack-ci.mjs:68-79`** — la sonda "migración aplicada" usa la llave
  de servicio y por tanto salta RLS: CI puede estar verde aunque la protección por usuario no
  exista. El uso del rol de servicio para crear el usuario de prueba sí es legítimo.
- **[BAJO] `tests/ayuda.js:87-99`** — limpieza y lectura se filtran solo por `sku`, sin
  `user_id` explícito ni verificación de que la fila leída sea del usuario autenticado.
- Sin hallazgos en: vistas / `SECURITY DEFINER` (no existen), autorización por
  `app_metadata`/`user_metadata` (no la hay), `UPDATE` con `WITH CHECK` del dueño (sí lo tiene),
  `DELETE`/`UPDATE` con su `SELECT` (sí), y el navegador nunca recibe llave secreta porque
  `server.js:16-27` la rechaza y eso sí está probado.

### Fragilidad de contrato

- **[ALTO] `tests/ayuda.js:61`** — seguía en el repo la aserción exacta del copy de `#feedback`
  que rompió CI el Día 6, justo lo que la skill nueva de este PR prohíbe (regla 13).
- **[MEDIO] `tests/inventario.spec.js:114`** — `dd.nth(1)`, prohibido por la regla 11 de la skill.
- **[MEDIO] `tests/inventario.spec.js:39`, `:125`** — contrato atado al copy exacto de mensajes.
- **[MEDIO] `entregas/dia-07/sin-skill-editar-producto.spec.js:12`** — el archivo de control no
  es ejecutable tal cual: importa `./ayuda.js` que no existe en su carpeta y está fuera de
  `testDir`, así que CI nunca lo recolecta.
- **[BAJO] `entregas/dia-07/sin-skill-editar-producto.spec.js:54`** — acumula las fragilidades
  que la skill previene (`toHaveText('Cantidad de Taladro manual actualizada.')`, `dd.nth(1)`
  en 4 líneas).

## Triage mío sobre cada hallazgo

| Hallazgo | Decisión | Por qué |
|---|---|---|
| `public/app.js:191-196` botón Cancelar | **Atendido en este PR** | Se agregó el caso a `tests/editar-producto.spec.js:64` siguiendo las reglas 10, 13 y 15; salió además el contrato oculto del `role="alert"` (ver §5 del README del día). |
| `tests/ayuda.js:61` copy exacto | **Atendido en este PR** | Es la causa del rojo del Día 6 y la skill que entrego lo prohíbe; dejarlo era entregar una regla que el propio repo viola. |
| Artefacto sube `test-results/` con trazas | **Pendiente, abierto a propósito de Erick** | No hay trace real que lo demuestre todavía; lo anoto en el PR y lo corrijo en el Día 8/9 junto con el `retention-days`, no a ciegas. |
| Logs antiguos con secretos | **Pendiente, es de Erick** | Borrar runs de Actions es acción sobre el repositorio público y no reversible; queda como comando propuesto, no ejecutado. |
| RLS sin prueba de dos usuarios | **Bloqueado** | Necesita el proyecto nube con OAuth y dos cuentas reales (tareas #17/#19/#20). El stack local de CI no levanta una segunda cuenta aún. |
| `Cancelar`, logout, ramas de error, `ocultar()` sin prueba | **Pendiente con orden** | Son deuda real pero no corresponden al objetivo del Día 7; los dejo listados en el pull request para el Día 8-10. |
| Sonda de CI con llave de servicio | **Pendiente** | Cambiarla exige exportar el JWT del usuario de prueba desde el preparador; lo hago en el Día 8 cuando el proyecto nube exista y la sonda pueda probar aislamiento. |
| `dd.nth(1)` y copys en `inventario.spec.js` | **Pendiente deliberado** | Mi regla 3 prohíbe tocar archivos existentes para que una prueba pase; editar el spec heredado en el mismo commit que documento como "sin skill vs con skill" ensucia la comparación. Sale como issue. |
| Archivo de control no ejecutable | **Corregido en la documentación** | El archivo es evidencia cruda del experimento: lo dejo intacto y documentó cómo volver a correrlo en el README del día. |
| Faltaba README del Día 7 | **Atendido** | Se escribe en este mismo commit. |
| PDFs y `.agents/skills/` de terceros | **No entran** | El commit enumera rutas explícitas, nunca `git add -A`. |
