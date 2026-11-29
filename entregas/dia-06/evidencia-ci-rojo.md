# Día 6 — CI rojo provocado y diagnóstico

Commit que rompe: `1293bf5` "Cambiar el mensaje de alta para demostrar un fallo en CI"
(cambio de una línea en `public/app.js`: el texto del `#feedback` dejó de decir
"se agregó al inventario").

## 1. `gh pr checks 11`

```
Pruebas unitarias y E2E	fail	4m32s	https://github.com/ErickRFM/mini-inventario/actions/runs/46226048077/job/141231240613
```

## 2. `gh run list --branch dia-06-ci --limit 3`

```
46226048077  failure  Día 6: pruebas automáticas en GitHub Actions   2026-11-29T04:43:32Z
46225341500  success  Día 6: pruebas automáticas en GitHub Actions   2026-11-29T04:33:37Z
46224978877  success  Día 6: pruebas automáticas en GitHub Actions   2026-11-29T04:28:58Z
```

El único cambio entre el `success` y el `failure` es el commit `1293bf5`.

## 3. `gh run view 46226048077 --log`

```
Pruebas unitarias   # pass 36
Pruebas unitarias   # fail 0
```

Las 36 pruebas unitarias siguen verdes: la lógica de datos (`agregarProducto`) no cambió.

## 4. `gh run view 46226048077 --log-failed`

```
✘   4 [escritorio] › tests/inventario.spec.js:57:3 › inventario › agrega un producto y lo persiste en Supabase (10.6s)
✘   5 [escritorio] › ... (retry #1) (10.8s)
Error: expect(locator).toContainText(expected) failed
  - Expect "toContainText" locator('#feedback') with timeout 10000ms
    - unexpected value ""
    - unexpected value "Telemetro láser quedó registrado en la tabla."
 at ayuda.js:61
> 61 |   await expect(page.locator('#feedback')).toContainText('se agregó al inventario');
    at agregarProducto (tests/ayuda.js:61:43)
    at tests/inventario.spec.js:61:5

8 failed
8 passed
```

## Diagnóstico

La causa no es Supabase, ni el stack del runner, ni el login: el paso
`Preparar el entorno de pruebas` terminó bien y las pruebas de `acceso` pasan. Fallan
justo las 8 pruebas que llaman al helper `agregarProducto` (`tests/ayuda.js:61`), en
ambos proyectos (`escritorio` y `movil`), y el log muestra el valor real del elemento:
`"Telemetro láser quedó registrado en la tabla."`.

Es decir, el contrato que verifica la aserción es el **texto del mensaje de alta**. Al
reescribir ese mensaje en `public/app.js:398` sin actualizar la aserción, el flujo
funcional sigue correcto (el producto se crea y se persiste) pero la interfaz ya no
cumple el texto que la prueba exige. El fallo es de regresión de copy/contrato de UI,
no de datos.

Reproducción local antes de subirlo (misma firma, sin CI de por medio):

```
8 failed
  [escritorio] › inventario › agrega un producto y lo persiste en Supabase
  [escritorio] › inventario › marca los productos por debajo del mínimo
  [escritorio] › inventario › no marca como stock bajo la cantidad igual al mínimo
  [escritorio] › inventario › actualizar la cantidad quita la marca de stock bajo
  [movil] › (las mismas 4)
8 passed (2.0m)
```

Corrección aplicada: devolver el mensaje a `se agregó al inventario`, que es el texto
que el contrato de UI y las pruebas comparten.
