# A/B del Día 8 — brazo de tratamiento (con el MCP propio)

Misma pregunta que al control, letra por letra:

> ¿Qué productos míos están por debajo del mínimo y cuántas unidades tengo que reponer en total?

Permisos del brazo: el único camino a los datos era `mcp-inventario/preguntar.py`, que levanta el
servidor `mcp-inventario/server.py` in-process con `fastmcp.Client`. Prohibido SQL manual, `.env`,
llave de servicio y REST.

Agente: subagente `general-purpose`, tarea `a1bb55e6897fa3cdc`. Duración real: 61 s, 8 usos de
herramienta.

## Lo que respondió

> **Solo 1 producto tuyo está por debajo del mínimo:**
>
> | Producto | SKU | Tienes | Mínimo | Faltan |
> |---|---|---|---|---|
> | Cinta métrica | BAJO-KNYKR1 | 2 | 5 | **3** |
>
> **Unidades totales a reponer: 3.** Nada más está en falta: el Escuadro de carpintero está en 7 vs
> mínimo 4, y el Nivel de burbuja en 5 vs mínimo 5, justo en el límite.

## Salida cruda del brazo

```
herramientas disponibles: buscar_producto, stock_bajo
[{"nombre":"Cinta métrica","sku":"BAJO-KNYKR1","cantidad":2,"minimo":5,"faltan":3}]
productos por debajo del minimo: 1  |  unidades por reponer: 3
```

`buscar_producto("cinta")` → la misma fila, sin `faltan`, `coincidencias: 1 (limite 50)`.
`buscar_producto("e")` → `Escuadro de carpintero` (7/4) y `Nivel de burbuja` (5/5),
`coincidencias: 2 (limite 50)`.

El agente reportó además que usó `list_tools` y obtuvo exactamente `buscar_producto` y `stock_bajo`,
y que no tocó SQL, `.env`, service_role ni REST.

## Los tres números contra la base

Verificados después con `psql` como postgres, no de memoria:

| Producto | cantidad | minimo | ¿`cantidad < minimo`? | faltan |
|---|---|---|---|---|
| Cinta métrica (BAJO-KNYKR1) | 2 | 5 | sí | 3 |
| Escuadro de carpintero (EDIT-GVPO6P) | 7 | 4 | no | — |
| Nivel de burbuja (IGUAL-I4XRYK) | 5 | 5 | no (límite exacto) | — |

Total a reponer = 3. Coincide con la respuesta del tratamiento.

El caso `5 vs 5` es el que distingue `<` estricto de `<=`, y se rompió la guarda para medirlo en vez
de razonarlo de memoria (`entregas/dia-08/evidencia-mutacion-menos-igual.txt`):

| Servidor | productos devueltos | unidades por reponer |
|---|---|---|
| `cantidad < minimo` (el entregado) | 1 | 3 |
| `cantidad <= minimo` (mutación) | 2 | 3 |

La mutación **no** cambió la suma: `Nivel de burbuja` entra con `faltan: 0`. Lo que rompe es el
conteo — un producto que está justo en el mínimo aparece como pendiente de reponer, que es justo el
falso positivo que la app corregió el Día 2. Un assertion sobre el total no detecta ese bug; uno
sobre la lista de productos sí.

## Comparación entre brazos

| | Control (sin MCP) | Tratamiento (con MCP propio) |
|---|---|---|
| Respondió la pregunta | No | Sí |
| Números concretos | Cero, y lo declaró | 1 producto, 3 unidades |
| Pasos hasta el dato | 8 lecturas + 3 comandos de shell | 1 `list_tools` + 3 `call_tool` |
| Datos que la app no expone | no aplica | `faltan` y la suma, inexistentes en el frontend |
| Riesgo de invento | nulo (se negó) | nulo (cada cifra sale de una fila devuelta) |
| Rol con el que leyó | ninguno | `inventario_lector` (solo SELECT) + RLS por GUC |

Lo que el MCP aportó no es "más rápido": es que **hizo la pregunta respondible**. La app nunca
calcula `Σ(minimo − cantidad)`, así que sin la herramienta el modelo solo podía describir la fórmula
o bajar todo el catálogo al navegador.
