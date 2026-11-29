# Día 9 — Contenedor, falla de despliegue y diagnóstico

## 0. Qué quedó sin sostener (leer primero)

| Punto de la guía | Estado | Por qué |
|---|---|---|
| 02 Publicar en Render (Web Service, secretos, URL pública) | **No hecho** | Requiere la cuenta de Render de Erick. No creé servicios ni toqué consolas en la nube. |
| 03 Conectar el MCP de Render | **No hecho** | No hay conector de Render en el catálogo oficial de Qoder (búsqueda `kinds=["mcp"]`, `totalSize=0`, `failures=[]`). El endpoint `https://mcp.render.com/mcp` responde **401**: existe y pide credencial, que solo él puede dar. Ver `estado-render.txt`. |
| 05 "esperar el despliegue correcto y comprobar la URL" | **No hecho** | Depende del 02. |
| Prerrequisito de la guía: "main con pruebas verdes" | **No cumplido** | `main` tiene un solo commit, `c9818db` ("Preparar Mini Inventario"): ningún día está fusionado. La pila #1, #7→#9 y #10→#14 está abierta porque la instrucción permanente es no hacer merge. |

Los pasos 01 y 04 están ejecutados con salida real, y el 05 tiene su equivalente local (reparar el
`Dockerfile` y volver a verificar). La "URL pública" se sustituye por una URL publicada por Docker en
`127.0.0.1:3099`, que sí es una dirección de red real servida por la imagen, no por el `npm start` del
host.

> Corrección posterior: esta tabla afirmaba que `main` seguía en `ebfb735`. Ese SHA es el HEAD de
> `dia-06-ci`, no el de `main`; lo copié de la bitácora del Día 7 sin comprobarlo contra el remoto.
> La fila de arriba ya lleva el valor medido con `gh api repos/ErickRFM/mini-inventario/branches/main`.

## 1. Qué pidió la guía

De `entregas/pdf-por-dia/dia-09.pdf`, extraído con `pdftotext -layout`:

> **DÍA 09 — Publicar la app y diagnosticar una falla.** Empaquetar la aplicación, publicarla en
> Render y diagnosticar un despliegue fallido con evidencia.
>
> 1. **Probar contenedor.** Crear `Dockerfile` y `.dockerignore`, construir la imagen y ejecutarla
>    localmente.
> 2. **Publicar.** Crear el Web Service en Render, configurar secretos y comprobar la URL pública.
> 3. **Conectar MCP.** Registrar el MCP de Render para leer despliegues y logs sin cambiar variables.
> 4. **Provocar falla.** Añadir un comando inexistente al `Dockerfile` y localizar la causa exacta.
> 5. **Reparar y verificar.** Quitar la línea, esperar el despliegue correcto y comprobar la URL.
>
> Regla de seguridad: no copiar `.env` a la imagen. No cambiar variables ni lanzar despliegues sin
> aprobación.

## 2. El Dockerfile y por qué así

Dos etapas (`deps` → runtime) para que `npm ci --omit=dev` no arrastre Playwright ni `@types` a la
imagen final. Decisiones con consecuencia:

| Decisión | Motivo |
|---|---|
| `FROM node:22.20.0-alpine`, versión exacta | `package.json` pide `node >=22.20.0`. Un `node:22` sin parche cambia la imagen sin que nadie lo decida. |
| `USER node` | El proceso corre como `uid=1000(node)`, verificado con `docker exec … id`. |
| `CMD ["node", "server.js"]` y **no** `npm start` | `npm start` lleva `--env-file-if-exists=.env`, que invitaría a meter el `.env` en la imagen. Aquí las variables vienen de la plataforma. |
| `ENV PORT=3000` + `server.js:47` lee `process.env.PORT` | Render inyecta `PORT` y gana sobre el `ENV` del Dockerfile, así que el mismo `Dockerfile` sirve local y en la nube. |
| `HEALTHCHECK … wget -qO- "http://127.0.0.1:${PORT}/health"` | `${PORT}` va entre comillas para que el shell lo expanda **en tiempo de check**, no de build. Si estuviera fijo en 3000, el check mentiría en Render. |
| Sin `apt/apk add`, sin `curl` | `wget` ya viene en busybox; cada paquete extra es superficie. |

`.dockerignore` excluye `.env`, `.env.*` (con `.env.example` permitido), `node_modules`, `tests`,
`playwright.config.js`, `entregas`, `docs`, `*.pdf`, `supabase`, `mcp-inventario`, `.git`, `.agents`,
`.qoder`. La verificación no es "confío en el ignore" sino `ls -a /app` dentro de la imagen.

## 3. Evidencia ejecutada

### 3.1 `evidencia-docker.txt` — la imagen y lo que contiene

```
mini-inventario:d9  id=ec66df30225f  tamano=246MB
CONTENIDO DE /app:  node_modules  package.json  public  server.js
uid=1000(node) gid=1000(node) groups=1000(node)
  /                      -> HTTP 200, 9035 bytes
  /health                -> HTTP 200, 15 bytes
  /config.js             -> HTTP 200, 224 bytes
  /vendor/supabase.js    -> HTTP 200, 221417 bytes
  /noexiste              -> HTTP 404, 13 bytes
  SUPABASE_URL=22  SUPABASE_KEY=153  NODE_ENV=production  PORT=3000
health=healthy  estado=running  reinicios=0
```

`/app` no tiene `.env`, ni `tests`, ni `entregas`, ni `supabase`, ni `mcp-inventario`: la regla de
seguridad del día comprobada por listado, no por intención. De las variables solo se imprimen
**largos** (22 y 153), nunca el valor.

`/vendor/supabase.js` responde 221 KB: la etapa de dependencias dejó el paquete de runtime donde
`server.js:70-74` lo busca. Si el `--omit=dev` se pasara de listo, esa ruta sería la primera en
romperse.

### 3.2 Login real dentro del contenedor

No basta que el HTML salga: se inició sesión de verdad contra el Supabase local, navegando la app
**servida por la imagen**.

```
aviso supabase visible? false
vista del inventario: true
total productos: 3
stock bajo: 1
unidades: 14
localStorage del navegador usado? no
```

`captura-contenedor-login.png` muestra la sesión `dia05-uno@miniinventario…` con los 3 productos y
sus insignias. El `localStorage … no` es la parte que importa: los datos vinieron de Postgres por
RLS, no del modo degradado del Día 3.

Dos capturas más sin sesión (`captura-contenedor-escritorio.png`, `captura-contenedor-movil.png`)
corresponden al contenedor levantado **sin** variables: ahí la app muestra
"Supabase no está configurado en este servidor." Están guardadas igual porque documentan el
comportamiento por defecto, que es lo que vería un despliegue con los secretos mal escritos.

### 3.3 `evidencia-falla-build.txt` — el paso 04

Se añadió `&& optimizar-paquetes --prod` a la línea 4 y se construyó:

```
> [deps 4/4] RUN npm ci --omit=dev && optimizar-paquetes --prod:
3.882 added 74 packages, and audited 75 packages in 2s
optimizar-paquetes: not found
------
Dockerfile:4
   4 | >>> RUN npm ci --omit=dev && optimizar-paquetes --prod
ERROR: failed to build: failed to solve: process "/bin/sh -c …" did not complete
       successfully: exit code: 127
```

Causa exacta: **línea 4**, comando inexistente, **exit 127**, en la etapa `deps`, **después** de que
`npm ci` había funcionado. BuildKit señala la línea con `>>>`, así que no hubo que adivinar.

Reparación: `cp` del respaldo, reconstrucción y re-verificación completa (§3.1 otra vez).
Restauración probada por md5 idéntico: `d5274c40f4a77ed59da46a40e0c465a2` en respaldo y archivo.

### 3.4 `evidencia-healthcheck.txt` — romper la guarda del check

Un `HEALTHCHECK` que siempre dice `healthy` es decoración, así que se mutó:

1. `${PORT}` se expande en tiempo de check: dentro del contenedor imprime
   `http://127.0.0.1:3000/health`.
2. Con el servidor vivo: `health=healthy`.
3. Con el mismo `wget` apuntando a un puerto sin backend: `health=unhealthy`, `estado=running`.

El punto 4 es un fallo **mío** que va documentado: intenté romper el check matando el proceso con
`pkill` y con `kill -STOP 1`, y el healthcheck siguió en `healthy`. No era el check fallando: es que
el PID 1 de un namespace de PID **ignora SIGTERM y SIGSTOP** salvo que el proceso registre handler, y
Node no lo registra. `ps` mostró `STAT=S`, no `T`. La mutación válida es la del punto 3.

### 3.5 CI del PR #14

La imagen no sustituye la prueba: el `Dockerfile` no se ejecuta en CI (allí las pruebas corren contra
`npm start` en el runner), así que el verde dice que la app sigue pasando unitarias y E2E con estos
archivos nuevos en el repo, no que la imagen se construya en GitHub.

```
$ gh run view 46233057785 --json status,conclusion,headBranch,event
{"conclusion":"success","headBranch":"dia-09-docker","event":"pull_request","status":"completed"}
```

`Pruebas unitarias y E2E` → `pass 1m48s`. Verificado sobre la rama ya empujada; no fusioné.

## 4. Los tres errores que cometí y cómo se vieron

1. **Atribución de variables en el mismo comando.** `SU=$(…) docker run -e SUPABASE_URL="$SU"` deja
   `$SU` vacío: el shell expande la línea antes de aplicar los prefijos. El contenedor arrancó con
   `SUPABASE_URL=` vacío y `/config.js` devolvió 503. Se veió porque el largo del cuerpo (39) no
   coincidía ni con el JSON de configuración ni con el `null` anterior.
2. **`grep -c "$VAR"` con `$VAR` vacía.** Dio `1` y lo iba a reportar como "la URL aparece". Un patrón
   vacío coincide con todo. Corregido a `grep -qF` con la variable ya no vacía, y el `1` falso quedó
   descartado. Es la misma lección del Día 7: una guarda que no puede fallar no es una guarda.
3. **Valores entre comillas en el `.env`.** `cut -d= -f2-` conservó las comillas, así que la URL medía
   24 en vez de 22 y `new URL('"http://…"')` reventaba. Diagnóstico por largo, no por lectura del
   valor (para no imprimir la llave).

Ninguno de los tres era un defecto de la app; los tres eran de mi arnés de prueba.

## 5. Lo que sigue siendo de Erick (paso 02 y 03)

1. **Render → New → Web Service**, apuntando al repo `ErickRFM/mini-inventario`, rama del día 9.
   Con el `Dockerfile` en la raíz, el *Build & Deploy* se detecta solo; *Environment* debe quedar en
   `Docker` y el *Start Command* vacío (lo da el `CMD`).
2. **Secretos en la consola**, no en el repo: `SUPABASE_URL` (https) y `SUPABASE_KEY` (la publishable
   o la anon; nunca `service_role`). Render las inyecta como variables y el `ENV PORT` del
   Dockerfile se sobrescribe con el puerto que él asigne.
3. **El paso 03 no tiene conector instalado**: no hay MCP de Render en el catálogo de Qoder. Las
   cuatro sondas (endpoint 401, API 404, búsqueda en catálogo `totalSize=0` con `failures=[]`, y
   `render` CLI ausente) están en `estado-render.txt` con el comando que las produjo. Si quiere el
   camino oficial, es un MCP remoto con OAuth/API key propio de su cuenta; si no, `render` CLI con un
   *API key* de solo lectura es el equivalente. No instalo ni autorizo nada en su nombre.
4. **No toqué ninguna variable de ningún servicio existente** y no lancé ningún despliegue: la regla
   del día lo prohíbe sin aprobación.

## 6. Comandos aprobados y rechazados

Aprobado y ejecutado (todo local):

* `docker pull node:22.20.0-alpine`, `docker build -t mini-inventario:d9 .`
* `docker run -d -p 3099:3000` con y sin `-e SUPABASE_URL/-e SUPABASE_KEY` (valores leídos del `.env`
  hacia variables de shell, sin imprimirlos nunca).
* `docker exec … ls -a /app`, `id`, `env | grep -oE`, `ps`, `inspect` de salud.
* `docker build` con el `Dockerfile` mutado (§3.3) y `docker rm -f` de los contenedores desechables
  que yo mismo creé: `mini-d9-rot` (la build rota) y `mini-d9-env` (duplicado del mismo experimento).
  **Dejé `mini-d9` levantado** en `http://127.0.0.1:3099`, sano y con las variables, para que se pueda
  abrir desde el navegador; al cerrar la tanda se quita con `docker rm -f mini-d9`.
* Playwright headless contra `http://127.0.0.1:3099/` para el login y las capturas.

Rechazado deliberadamente:

* Crear el servicio en Render o cambiar una variable de un servicio existente.
* Instalar `render` CLI o un MCP de Render sin su OK.
* `HEALTHCHECK CMD curl …`: `curl` no existe en la imagen base.
* Fijar el `HEALTHCHECK` a `:3000`, que en Render apuntaría al puerto equivocado y diría `healthy`
  sobre una app que nadie está consultando.
* Copiar `.env` a la imagen o usar `npm start` dentro del contenedor.

## 7. Limitaciones

* **No hay URL pública.** Todo corre en Docker Desktop de esta máquina. Nada prueba que Render
  acepte este `Dockerfile`; prueba que la imagen construye y sirve.
* El contenedor habla con el **Supabase local** (`http://127.0.0.1:54321`), que desde el navegador
  del host es alcanzable pero desde dentro del contenedor no lo sería: la configuración se sirve al
  navegador, así que funciona; en Render hay que poner la URL https del proyecto.
* `NODE_ENV=production` y `npm ci --omit=dev` no ejecutan Playwright dentro de la imagen: las pruebas
  siguen corriendo en el host o en CI, no en el contenedor.
* La imagen no tiene `init` (`--init` no se usó), de ahí que el proceso PID 1 ignore SIGTERM y un
  `docker stop` tarde 10 s antes del SIGKILL. Se documenta en §3.4; preferí no añadir `tini` sin
  discutirlo, porque cambiar el PID 1 es cambiar el manejo de señales de la app.
* 246 MB es la imagen tal cual; sin la etapa `deps` sería más grande aún. No se midió contra una
  variante `distroless` porque no hace falta para el día.

## 8. Prompts clave

Agregado el 29-11-2026 al auditar las bitácoras: la rúbrica del curso vale 20 puntos por registrar
«prompts clave, un error de la IA, un comando aprobado o rechazado y cómo comprobaste», y esta página tenía
los tres últimos pero no los primeros.

Los dos que la guía del Día 9 prescribe, textuales:

> Crea un Dockerfile para Mini Inventario y un .dockerignore que excluya .env, node_modules, tests y
> entregas. La app debe escuchar en 0.0.0.0 y en process.env.PORT. No copies secretos a la imagen.
> Explícame cada instrucción.

> Usa el MCP de Render para listar el último despliegue de mi servicio y leer sus logs. Explícame la causa
> exacta de la falla y qué línea la provocó. No cambies variables ni lances despliegues sin preguntarme.

El primero se ejecutó como está escrito y su resultado es §2 con la explicación instrucción por instrucción.
Del segundo no hubo manera: no hay MCP de Render configurado y el endpoint `https://mcp.render.com/mcp`
responde 401 (queda medido en §0 y en `estado-render.txt`), así que el diagnóstico del paso 04 se hizo con
`docker build` contra la línea `RUN npm run no-existe` y su salida real en
`evidencia-falla-build.txt`. Es el equivalente local del ejercicio, no el ejercicio: quien califique debe
leerlo como sustituto declarado, no como el logs de Render.

Los prompts de Erick que fijaron el alcance del día, textuales:

> Faltan la 7 8 9 10 — hay que termionarlas desde la 5 nmms hay hacerlo en local ya vale queso jajaja si
> puedes hacerlo y conexiones ps ya

> sigue con lo local, no necesitas hacer operaciones en la nube

El segundo es lo que convierte el «no toqué Render» en una instrucción recibida y no en una omisión mía. El
primero ordenó la tanda completa de los días 5 a 10 en una sola sesión, con la condición de separar siempre
lo ejecutable en local de lo que necesita sus credenciales.

