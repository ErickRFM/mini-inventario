# Día 10 — Incidente de principio a fin

## 0. Qué quedó sin sostener (leer primero)

| Punto de la guía | Estado | Por qué |
|---|---|---|
| 02 "Confirmar el problema **en producción**" | **Sustituido** | No hay producción: el Día 9 no se publicó en Render (paso 02 de ese día es de Erick) y el `.env` apunta al stack local. La reproducción se hizo contra el stack local de Supabase y la app servida por la imagen Docker en `127.0.0.1:3099`. |
| 05 "Verificar producción" y la evidencia "URL verificada" | **No hecho** | Mismo motivo. No existe una URL pública que verificar. |
| Prerrequisito "main con pruebas verdes" | **No cumplido** | `main` tiene **un solo commit**, `c9818db` ("Preparar Mini Inventario"): ningún día está fusionado. La pila de pull requests #1, #7→#9 y #10→#16 queda abierta; no fusiono. |

Lo que **sí** está ejecutado: hipótesis escrita, reproducción con captura y datos de apoyo, issue #15
abierto con `gh`, prueba roja antes, corrección en base, prueba verde después en local **y en CI**
(PR #16, `conclusion=success`), y la verificación de que la web no regresionó.

### 0.1 Predije mal por qué CI iba a quedar rojo, y me equivoqué

Asumí que CI corría contra un proyecto remoto de Supabase al que habría que aplicar la migración a
mano, así que escribí en la descripción del PR que el job iba a quedar rojo. No fue así:

```
$ gh run view 46234620397 --log | grep SUPABASE_URL
  SUPABASE_URL: http://127.0.0.1:54321
$ grep -n "supabase('start'" scripts/preparar-stack-ci.mjs
64:  supabase('start', '--exclude', CONTENEDORES_EXCLUIDOS);
```

CI levanta un stack **efímero** con `supabase start` en el runner, y ese comando aplica
`supabase/migrations/` en orden de marca de tiempo. La migración nueva estaba en el repo, así que el
runner la aplicó y la prueba pasó por la razón correcta. El verde de CI es además la prueba más fuerte
de que el archivo es reproducible desde cero: no depende de que yo lo haya ejecutado a mano.

Lo que sí sigue siendo cierto: no hay proyecto remoto al que aplicar nada, porque no hay proyecto
remoto. La nota del PR se corrigió al descubrir esto.

### 0.2 Y también afirmé mal dónde estaba `main`

La tabla de arriba decía "`main` sigue en `ebfb735`". Falso: `ebfb735` es el HEAD de `dia-06-ci`, o
sea el punto del que **partió** el Día 7 (así lo registró `entregas/dia-07/README.md`). Lo copié a
las bitácoras del Día 9 y del Día 10 como si fuera la posición de `main`, y nunca lo comprobé contra
el remoto:

```
$ gh api repos/ErickRFM/mini-inventario/branches/main --jq '.commit.sha'
c9818db
$ gh api 'repos/ErickRFM/mini-inventario/commits?sha=main' --jq '.[].commit.message'
Preparar Mini Inventario
```

`main` tiene **un solo commit**. Ninguno de los diez días está fusionado, lo cual es consecuencia
directa de "no hagas merge" y no un accidente, pero la cifra que escribí estaba mal y hacía parecer
que el Día 6 sí había llegado a `main`. El mismo error estaba en `entregas/dia-09/README.md` y se
corrige en su propia rama (`dia-09-docker`, PR #14).

### 0.3 Cuáles pull requests tienen CI y cuáles no

Para que no se lea "todo el stack está verde" donde no lo está:

| PR | Rama | CI |
|---|---|---|
| #1, #7, #8, #9, #10 | `dia-01/entrega`…`dia-05-pruebas` | **sin checks** |
| #11, #12, #13, #14, #16 | `dia-06-ci`…`dia-10-incidente` | `pass` |

No es que los cinco primeros fallen: es que **nunca corrieron**. `.github/workflows/ci.yml` se agregó
el Día 6, y en un evento `pull_request` de mismo repositorio GitHub usa el workflow tal como existe en
el *head* del PR. Esos cinco heads no tienen archivo, así que no hay job que listar:

```
$ gh pr checks 10
no checks reported on the 'dia-05-pruebas' branch
$ git cat-file -e 9fd1f4e:.github/workflows/ci.yml
fatal: path '.github/workflows/ci.yml' exists on disk, but not in '9fd1f4e'
$ gh run list --branch dia-05-pruebas        # (salida vacía, igual que en las otras cuatro ramas)
```

Consecuencia práctica para Erick al fusionar en orden #7→#16: del #10 hacia atrás no hay evidencia
automática que lo respalde, y desde #11 ya la hay. Si se quiere CI en los primeros, la única forma
honesta es que ese workflow llegue rebaseando hacia atrás, no reetiquetarlos como verdes.

> La salida cruda de cada paso está en este mismo directorio: `evidencia-reproduccion.txt`,
> `evidencia-prueba-roja.txt`, `evidencia-migracion.txt`, `evidencia-post-migracion.txt`,
> `evidencia-prueba-verde.txt`, `evidencia-ci-infra-falla.txt`, las dos `captura-*.png` y el script
> reproducible `probar-sku-duplicado.py`. El texto de abajo cita esas salidas, no las resume de memoria.

## 1. Qué pidió la guía

> **DÍA 10 — Resolver un incidente de principio a fin.** Recorrer el ciclo completo: reproducción,
> issue, prueba que falla, corrección y verificación en producción.
> 01 Leer el reporte (cantidad negativa o SKU duplicado) y escribir una hipótesis. 02 Reproducir.
> 03 Abrir issue con `gh`. 04 Escribir la prueba que falla antes de corregir. 05 Corregir y publicar.
>
> Regla de seguridad: pedir aprobación antes de modificar datos o aplicar SQL.
> **La protección debe existir en web y base.**

## 2. 01 — El reporte y la hipótesis

De los dos candidatos del enunciado, **la cantidad negativa no es un incidente**: está bloqueada en los
dos lados. Se verificó primero para no ir a cazar algo que ya estaba bien:

```
cantidad negativa  sku='D10-NEG'   -> HTTP 400 rechazada  23514 ... check constraint
minimo negativo    sku='D10-NEGM'  -> HTTP 400 rechazada  23514 ... check constraint
```

**El SKU duplicado sí lo es.** Hipótesis escrita antes de tocar nada, a partir de leer la migración:

> El índice único es `(user_id, lower(sku))` y el check es `sku = upper(sku)`. Ninguna de las dos
> expresiones elimina espacios. `lower('ABC ')` ≠ `lower('ABC')`, así que la base puede guardar dos
> filas que el usuario lee como el mismo SKU. El formulario no puede crearlas porque
> `normalizarSku()` recorta, pero la API no lo sabe.

La hipótesis se comprobó ejecutando, no razonando: §3.

## 3. 02 — Reproducción

`entregas/dia-10/probar-sku-duplicado.py` (auto-limpiable, re-ejecutable) contra la API autenticada:

```
  sku limpio         sku='D10-ESP'      -> HTTP 201 ACEPTADA
  sku con espacio    sku='D10-ESP '     -> HTTP 201 ACEPTADA
  sku doble espacio  sku='D10-ESP  '    -> HTTP 201 ACEPTADA
filas guardadas que el usuario lee como 'D10-ESP': 3
  sku almacenado = 'D10-ESP'   (longitud 7)
  sku almacenado = 'D10-ESP '  (longitud 8)
  sku almacenado = 'D10-ESP  ' (longitud 9)
```

Y en el navegador (`captura-incidente-sku-duplicado.png`, sesión real dentro del contenedor del Día 9):

```
tarjetas que el usuario ve con SKU D10-ESP: 3
  'Sonda sku doble espacio'  sku 'D10-ESP' (7)  cantidad 1
  'Sonda sku con espacio'    sku 'D10-ESP' (7)  cantidad 1
  'Sonda sku limpio'         sku 'D10-ESP' (7)  cantidad 1
resumen  Productos: 6 | Stock bajo: 4 | Unidades: 17
```

El detalle que hace el bug confuso es que **las tres tarjetas pintan exactamente el mismo texto**:
`listarProductos` pasa por `normalizarSku`, que recorta al leer. El usuario ve tres `D10-ESP`
indistinguibles, sin forma de saber cuál es cuál, y el resumen las cuenta como tres productos.

## 4. 03 — Issue

<https://github.com/ErickRFM/mini-inventario/issues/15> — con pasos de reproducción (la salida real,
no una descripción), la causa señalada en la migración, lo que **sí** funciona para que no se lea como
"la base no valida", seis criterios de aceptación y la nota de que la migración toca datos.

## 5. 04 y 05 — Prueba roja, corrección, prueba verde

### 5.1 Roja

`tests/sku-duplicado.spec.js`, tres casos: la base rechaza el duplicado con espacios, el rechazo no
altera la fila original, y el formulario web sigue recortando (regresión de la guarda que ya existía).

```
$ npx playwright test tests/sku-duplicado.spec.js     # antes de la migracion
exit code real: 1
    Error: la base acepto 'D15ESP-9EHS5K ' (HTTP 201) en lugar de rechazarlo
    Error: el duplicado se acepto: {"estado":201}
    Error: la base acepto 'D15ESP-TBYWTE ' (HTTP 201) en lugar de rechazarlo
    Error: el duplicado se acepto: {"estado":201}
  4 failed
  2 passed (15.0s)
```

Fallan los dos casos de base en ambos viewport; pasa el de web, que es justo la asimetría que
denuncia el issue.

### 5.2 La corrección es SQL, no JavaScript

No toqué `public/productos.js`: la guarda de web ya existía y funciona. El hueco era la base, así que
`supabase/migrations/20261129064500_sku_sin_espacios.sql` hace tres cosas en una transacción:

1. un bloque `do $$ … $$` que **cuenta grupos de filas que colisionarían al recortar** y, si hay
   alguno, `raise exception` y aborta;
2. `update productos set sku = btrim(sku) where sku <> btrim(sku)`;
3. reemplaza el check por `sku = btrim(sku) and sku = upper(sku) and char_length(sku) between 1 and 40`.

El paso 1 es el que convierte esto en una migración que se puede aplicar sobre una base sucia sin
decidir por el usuario qué SKU se pierde.

### 5.3 Primero se rompió la guarda de la migración

Antes de fiarme del paso 1, se sembró una colisión real y se ejecutó el archivo:

```
filas sembradas a proposito: D10-COL (7) y 'D10-COL ' (8)
$ psql -v ON_ERROR_STOP=1 -f 20261129064500_sku_sin_espacios.sql
BEGIN
ERROR:  abortado: 1 grupos de filas comparten SKU al recortarlo; hay que decidir cuales se quedan
exit=3
el rollback no toco nada (constraint sigue siendo el viejo):
CHECK (((sku = upper(sku)) AND ((char_length(sku) >= 1) AND (char_length(sku) <= 40))))
y las filas siguen ahi para que decida una persona: D10-COL (7) / 'D10-COL ' (8)
```

Sin colisión, y dejando a propósito **una** fila sucia para que el paso 2 tuviera trabajo real:

```
BEGIN / DO / UPDATE 1 / ALTER TABLE / ALTER TABLE / COMMIT      exit=0
constraint despues: CHECK (((sku = btrim(sku)) AND (sku = upper(sku)) AND (...)))
filas sin recortar: 0
la fila que estaba sucia quedo normalizada: D10-COL (7)
```

### 5.4 Verde

```
$ npx playwright test tests/sku-duplicado.spec.js
exit code real: 0
  6 passed (14.3s)
```

El mismo script de reproducción, después de la migración:

```
  sku limpio         -> HTTP 201 ACEPTADA
  sku con espacio    -> HTTP 400 rechazada  23514
  sku doble espacio  -> HTTP 400 rechazada  23514
filas guardadas que el usuario lee como 'D10-ESP': 1
```

Y sin regresión visible (`captura-post-migracion.png`): 3 tarjetas reales, `Productos 3 · Stock bajo 1
· Unidades 14`, y alta desde el formulario con `  d10-post  ` → se guarda recortada y en mayúsculas.

### 5.5 CI del PR #16

Tres corridas sobre tres heads, todas verdes, todas con los seis casos nuevos ejecutándose:

| HEAD | Run | Resultado |
|---|---|---|
| `7312f49` | 46234620397 | `conclusion=success` |
| `64fc2ce` | 46235129463 | `conclusion=success` |
| `2c9f02e` | 46235254860 | `conclusion=success` |
| `8a364a3` | 46235490852 | intento 1 **falló en el paso de infraestructura**, intento 2 `conclusion=success` |

El intento 1 no falló en una prueba: reventó en "Preparar el entorno de pruebas", antes de que
Playwright corriera. La causa está en §6(c), y es un defecto del `supabase/config.jsonc` que yo dejé en
el repo.

```
$ gh run view 46235254860 --log | grep sku-duplicado.spec.js
  ✓  12 [escritorio] › tests/sku-duplicado.spec.js:44:1 › la base rechaza un SKU duplicado que solo difiere en espacios (109ms)
  ✓  13 [escritorio] › tests/sku-duplicado.spec.js:65:1 › el rechazo no modifica la fila que ya existia (22ms)
  ✓  14 [escritorio] › tests/sku-duplicado.spec.js:86:1 › el formulario web sigue recortando el SKU antes de guardarlo (403ms)
  ✓  26 [movil]     › tests/sku-duplicado.spec.js:44:1 › la base rechaza un SKU duplicado que solo difiere en espacios (227ms)
  ✓  27 [movil]     › tests/sku-duplicado.spec.js:65:1 › el rechazo no modifica la fila que ya existia (22ms)
  ✓  28 [movil]     › tests/sku-duplicado.spec.js:86:1 › el formulario web sigue recortando el SKU antes de guardarlo (453ms)
```

No basta con ver `pass`: se comprobó en el log que los seis casos nuevos **corrieron**, y la aserción
`conEspacio.codigo === '23514'` no puede ser verdadera si el `insert` fue `201` (en ese caso `codigo`
queda `undefined`). El verde viene de la guarda, no de una prueba vacía.

## 6. Tres cosas que encontré por el camino y no arreglé

**a) El log de Playwright imprime la cabecera `apikey` y el JWT del usuario.** La primera corrida verde
falló por un `ECONNRESET` del proxy Kong local a mitad de un `POST`, y el volcado de contexto del
reporter incluyó la clave anon y un token de sesión real del usuario de prueba. En el stack local eso
son credenciales de demo, pero en un proyecto de Supabase de verdad el artefacto sería un JWT válido.
No lo arreglé porque toca `playwright.config.js` y `.github/workflows`, y la regla del proyecto dice no
modificar esos archivos para que una prueba pase. Queda como recomendación explícita:

* `test-results/` se sube como artefacto en CI (líneas 46-53 del workflow) y con `trace:
  retain-on-failure` ese zip guarda las cabeceras de cada petición. Bastaría con no subir
  `test-results/`, o con `trace: 'retain-on-failure'` → `'off'` para las peticiones de API. Es la misma
  clase de fuga que se cerró el Día 6 en el preparador de CI.
* El `ECONNRESET` es intermitente del proxy local, no de la prueba: el segundo corrido dio 6/6. CI ya
  tiene `retries: 1`, que es lo que absorbe ese reinicio.

**b) El índice único sigue sin `btrim()`, y el CHECK nuevo solo cierra el espacio simple.** Lo que quedó
arreglado es el caso del reporte (`sku = btrim(sku)` rechaza espacios), pero **no** puedo decir que "la
unicidad es correcta" en general: `btrim(s)` sin segundo argumento recorta solo el carácter espacio, así
que un SKU acolchado con tabulador o NBSP sigue pasando. Medido en el stack local, mismo día:

```
select ('X' || chr(9))  = btrim('X' || chr(9));   -- t  -> el tab NO se recorta
select ('X' || chr(160))= btrim('X' || chr(160)); -- t  -> el NBSP NO se recorta
select ('X' || chr(10)) = btrim('X' || chr(10));  -- t  -> el salto de línea tampoco
```

Y la consecuencia, probada con un `begin` / `rollback` (0 filas residuales después):

```
ZZTAB    | largo 5 | pasa_check t
ZZTAB\t  | largo 6 | pasa_check t     -- dos filas del mismo usuario, el usuario lee el mismo SKU
```

Por la web esto no entra: `normalizarSku` usa `String.prototype.trim()`, y medido en Node ese sí recorta
tab y NBSP (`("X"+"\t").trim() === "X"` y con `\u00a0` también, longitud 1 en los dos casos). O sea: el
hueco queda para quien escribe directo en la API o en `psql`, que es exactamente el caso que las líneas
4-6 de la propia migración describen. El cierre sería `check (sku = btrim(sku, E' \t\n\r\v\f' || chr(160)))`,
y no lo metí aquí para no sumar una segunda migración al PR del incidente. Queda en §10 como hallazgo
aceptado del revisor. El índice construido en el Día 4 sigue siendo `(user_id, lower(sku))` sin recortar, y `lower()` tampoco recorta:
si alguien elimina el CHECK en el futuro, el índice ya no sostiene la invariante por sí solo. Un índice
funcional sobre `(user_id, lower(btrim(sku)))` sería la defensa en profundidad; no lo cambié aquí para
no mezclar dos migraciones en el mismo PR del incidente.

Lo que sí vale la pena nombrar como lección: `nombre` exigía `nombre = btrim(nombre)` y `sku` no. Fue
una asimetría de la migración original del Día 4, no una regresión posterior. Cuando la normalización
vive solo en el front, cada cliente nuevo (móvil, importación, MCP de escritura) re-crea el bug.

**c) El stack de CI usa puertos fijos y por eso dos pushes míos en colisión pueden romperlo.** El
intento 1 del run `46235490852` (head `8a364a3`) murió así, sin que ninguna prueba llegara a correr:

```
failed to start docker container "supabase_db_taller": failed to set up container networking:
driver failed programming external connectivity on endpoint supabase_db_taller: failed to bind
host port 0.0.0.0:54322/tcp: address already in use
```

No es aleatorio: `supabase/config.jsonc` fija `"project_id": "taller"` y los puertos `54321` (Kong),
`54322` (Postgres) y `54320` (shadow), así que **todo** job de este repo intenta publicar exactamente
esos puertos con el mismo nombre de contenedor. Ese día acumulé cuatro pushes en cinco minutos y había
tres jobs `supabase start` simultáneos. El `retries: 1` de Playwright no cubre esto porque el fallo es
anterior a las pruebas: es un paso del workflow.

Lo dejo documentado en lugar de arreglarlo en este PR, por dos motivos: tocar `.github/workflows` o el
config para "que pase CI" es justo lo que la regla del proyecto prohíbe, y el arreglo merece su propia
revisión. El candidato mínimo es un `concurrency` group en el job para serializar las corridas de CI;
la alternativa más limpia sería quitar los puertos fijos del config, pero eso rompe la comodidad de
apuntar el `.env` local a `54321` y no es un cambio de un renglón.

## 7. Comandos aprobados y rechazados

Aprobado y ejecutado (todo local):

* `POST/DELETE` a la API autenticada del stack local para sembrar y retirar sondas (`D10-*`, `D15-*`).
* `insert` de una pareja en colisión y su posterior `delete`, para romper la guarda de la migración.
* Aplicar la migración con `psql -v ON_ERROR_STOP=1 -f` dentro de `supabase_db_taller`.
* `npx playwright test tests/sku-duplicado.spec.js` (solo mi archivo, como manda la skill de pruebas).
* Navegación headless contra `127.0.0.1:3099` para las dos capturas.

Rechazado deliberadamente:

* Aplicar esta migración a cualquier proyecto remoto. No hay MCP de Supabase autenticado ni aprobación.
* Borrar o fusionar filas en colisión por decisión propia: la migración aborta y deja que un humano
  elija, que es lo que pide la regla "pedir aprobación antes de modificar datos".
* Cambiar `playwright.config.js` o el workflow de CI para tapar la fuga del punto 6a.
* Modificar `public/productos.js`: la guarda de web ya estaba y no era el defecto.

## 8. Reflexión final del curso

El incidente no apareció donde la guía sugería buscarlo (cantidad negativa, que estaba bien protegida)
sino en la costura entre dos capas: la web normalizaba y la base no. Eso es lo que el curso intenta
enseñar con "la protección debe existir en web y base" — y es lo que separa una prueba E2E de una
prueba de UI: la de UI habría pasado, porque el formulario nunca manda espacios sueltos.

De los diez días, lo que más se repitió como fuente de fallos no fue el producto sino mi propio arnés:
pruebas que pasaban porque el patrón de búsqueda estaba vacío (`grep -c ""`), comparaciones por nombre
en vez de por SKU, un "cualquier excepción cuenta como bloqueo", y un conteo sobre filas que el script
mismo había borrado. De ahí la regla que me quedó del curso: **antes de fiarme de un verde, lo rompo**.
La migración de hoy abortó en la primera corrida precisamente porque sembré la colisión a propósito.

Y lo mismo aplica a lo que **escribo**, no solo a lo que pruebo. En estos dos últimos días publiqué dos
afirmaciones que resultaron falsas sin que nadie me las discutiera: que CI quedaría rojo hasta aplicar
la migración a mano (§0.1) y que `main` estaba en `ebfb735` (§0.2). La primera la desmontó el propio log
del run; la segunda la desmontó un `gh api` de tres segundos que nunca había corrido. Las dos salieron
de copiar un valor de una bitácora anterior en vez de medirlo otra vez, y ambas estaban en documentos ya
publicados. Un SHA que recuerdo es tan sospechoso como un verde que no rompí.

## 9. Prompts clave

Sección agregada el 29-11-2026 al auditar las diez bitácoras: la rúbrica del curso pide «los prompts clave
que usaste» y esta página no los tenía. Los textos salen de la guía original y del historial de la sesión.

Los dos que la guía del Día 10 prescribe, tal cual:

> Tenemos este reporte de producción: [pega el reporte]. Usa playwright-cli en la URL pública para
> reproducirlo y toma una captura. Revisa los logs recientes con el MCP de Render y consulta los datos con
> Supabase en solo lectura. Explica la causa. No cambies nada todavía.

> Corrige el issue validando el dato en la web y agregando una restricción en la base con una migración
> mediante el MCP de Supabase. Primero muéstrame cuántas filas incumplen la regla y propón qué hacer con
> ellas. Espera mi aprobación antes de modificar datos o aplicar el SQL. Después corre las pruebas.

Ninguno de los dos era ejecutable literal en este proyecto, y la diferencia importa para calificar el día:

* «URL pública» y «MCP de Render» no existen: nunca hay servicio en Render ni conector instalado (tarea #31,
  pendiente de Erick). La reproducción se hizo contra el contenedor local `mini-d9` en `127.0.0.1:3099`, que
  sí es una dirección de red real servida por la imagen, y quedó marcada como sustituto en §0.
* «MCP de Supabase» tampoco estaba disponible: el servidor se desconectó a mitad de tanda. El conteo de filas
  en colisión y la aplicación de la migración se hicieron con `psql` dentro de `supabase_db_taller`, solo en
  la base local (§7 lo lista como rechazo deliberado respecto a entornos remotos).
* «Espera mi aprobación antes de modificar datos» sí se cumplió al pie de la letra: la migración aborta ante
  colisiones en lugar de decidir, y ninguna fila existente fue borrada ni reasignada.

Los que de verdad movieron el trabajo, textuales del historial:

> sigue con lo local, no necesitas hacer operaciones en la nube

> revisa que esten completos los reportes y tengan todo

El primero acotó el alcance a lo que yo podía ejecutar sin consolas ajenas; el segundo produjo esta sección,
la §10 y las correcciones de las bitácoras de los días 1, 2, 4, 5, 7, 9 y 10.

## 10. Revisión del subagente `revisor-pr` enrutado por nombre, y su triage

El Día 7 quedó con una limitación abierta: el revisor existía y producía hallazgos, pero solo cuando se
despachaba como `general-purpose` leyendo el archivo de rol, nunca con el nombre `revisor-pr`. Esta sección
cierra esa prueba sobre el diff de este propio PR.

**Cómo se corrió.** Dos despachos, misma petición, mismo árbol de trabajo:

| Despacho | Árbol cargado | `maxTurns` en el archivo | Resultado |
|---|---|---|---|
| 1 | `dia-10-incidente` | 12 | `Reached the maximum turn limit (12)`, sin hallazgos |
| 2 | `dia-07-skill` (donde vive la corrección `4dd3ebe`) | 30 | revisión completa, **12 hallazgos** |

Salida cruda: `entregas/dia-10/revisor-pr-dia10.yaml`. Diff revisado: `git diff dia-09-docker...dia-10-incidente`
(12 archivos). Integridad: `git status --porcelain` con sha256 `b7f4b0c74ccd5f299dec0c91548731f83478a3a22478787a880a3925deaf5d68`
idéntico antes de los dos despachos y después — no tocó ningún archivo, que es lo mínimo que se le pide a un
revisor de solo lectura.

**Triage.** El revisor no tiene por qué tener razón, así que cada hallazgo se midió antes de aceptarlo:

| # | Hallazgo (gravedad del revisor) | Veredicto | Con qué |
|---|---|---|---|
| 1 | El CHECK no cubre tab/NBSP (ALTO) | **aceptado, verificado en base** | `btrim` sin 2.º argumento no recorta `chr(9)`, `chr(160)` ni `chr(10)`; dos filas `ZZTAB` / `ZZTAB\t` conviven. Corregido el texto de §6 b), que sí lo afirmaba demasiado fuerte |
| 2 | Los pasos 1 y 2 de la migración no tienen prueba automatizada (ALTO) | **aceptado** | CI aplica migraciones sobre stack vacío; la guarda `raise exception` y el `update` solo corrieron a mano (`evidencia-migracion.txt` bloques A y B) |
| 3 | La fuga de JWT a artefacto sigue abierta (ALTO) | **aceptado, ya era deuda** | es el ítem a) de §6; el diff no añade secretos (grep `eyJ`/`service_role` = 0), el riesgo es `test-results/` + `trace: retain-on-failure` |
| 4 | «hoy la unicidad es correcta» es más de lo que el CHECK sostiene (MEDIO) | **aceptado, corregido** | reescrito en §6 b) con la medición del tab/NBSP |
| 5 | La transcripción del navegador pre-migración no tiene evidencia conmutada (MEDIO) | **a medias** | la parte de base sí está versionada (`evidencia-reproduccion.txt:12-15`, tres filas de longitud 7/8/9); el resumen `6 / 4 / 17` solo existe en el README y su fuente declarada es `captura-incidente-sku-duplicado.png`. Verifiqué que el PNG existe y es 1280×900 real, pero no puedo re-oleer los píxeles desde aquí: queda como cita de la captura, no como salida de texto |
| 6 | `toHaveText(String(base + 1))` es un contador absoluto (MEDIO) | **no sostenido** | `base` se lee dentro de la misma prueba (línea 90), no es un literal; las filas residuales no cambian el delta. Sí acierta en que es redundante: la persistencia real la verifica `leerFila` (línea 103) |
| 7 | El `.py` borra contra lo que apunte `.env` sin guarda (MEDIO) | **aceptado como riesgo** | `limpiar()` corre unconditional (líneas 108-110) sobre `BASE` leído del entorno. Falta una guarda de loopback; anotado en deudas |
| 8 | Dos pruebas puras de API se duplican en escritorio y móvil (MEDIO) | **aceptado, y cambia la lectura del rojo** | los `4 failed` de `evidencia-prueba-roja.txt` son **2 aserciones × 2 proyectos**, no 4 fallos distintos: el nombre del caso se repite con `[escritorio]` y `[movil]` |
| 9 | Limpieza acoplada al prefijo `D15` y `DELETE` sin comprobar respuesta (BAJO) | **aceptado** | líneas 112-121 del spec; `borrarSkus` del helper sí lanza, este `afterEach` no |
| 10 | El `.py` autentica al importar y deja texto obsoleto (BAJO) | **aceptado** | línea 130 dice «exige sku = upper(sku)» y quedó copiado en `evidencia-post-migracion.txt:19` justo después de la migración que añadió `btrim` |
| 11 | `UPDATE` + `ADD CONSTRAINT` sin `lock_timeout` (BAJO) | **aceptado** | líneas 32-43; inocuo en el stack local, bloqueante con tráfico real |
| 12 | El comando citado en `evidencia-migracion.txt:8` no es el que se ejecutó (BAJO) | **aceptado, corregido** | la línea 10 del mismo archivo dice `psql:/tmp/mig.sql:27`; se anotó el comando real sin tocar la salida |

Lo que el revisor **no** encontró también importa y es lo que el Día 8 y el 10 venían persiguiendo: cero
secretos en las líneas añadidas, cero aserciones sobre el copy de `#feedback` (la regla 13 de la skill del
Día 6 se respetó sin que nadie se lo recordara), cero selectores posicionales, y ninguna regresión de RLS —
el diff no toca políticas, el índice único sigue acotado por `user_id`.

**Balance del día 7 cerrado a medias.** El despacho por nombre funciona y produce hallazgos, pero con
`maxTurns: 12` —el valor que arrastran las ramas `dia-08-mcp`, `dia-09-docker` y `dia-10-incidente` porque
`4dd3ebe` vive solo en `dia-07-skill`— la revisión no termina. Verificado con `git merge-base --is-ancestor
4dd3ebe dia-10-incidente` → **no**. Cuando la pila se fusione en orden #12→#13, el archivo de #12 (30) gana
porque el lado de #13 no cambió ese archivo desde su base común `c368622`, así que la fuga del límite se
cierra sola al fusionar; mientras tanto, cualquier revisión desde una rama posterior seguirá cortada en 12.
