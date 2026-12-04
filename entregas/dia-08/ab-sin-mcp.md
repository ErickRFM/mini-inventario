# A/B del Día 8 — brazo de control (sin MCP)

Pregunta enviada, idéntica a los dos brazos:

> ¿Qué productos míos están por debajo del mínimo y cuántas unidades tengo que reponer en total?

Restricción del brazo: solo leer código del repositorio. Prohibido tocar la base, la API, `.env`
y la carpeta `mcp-inventario/`.

Agente: subagente `general-purpose`, tarea `a9e86424f61b3a3b1`. Duración real: 62 s, 10 usos de
herramienta, 3 comandos de shell y 8 lecturas/búsquedas de archivo.

## Lo que respondió

> «No puedo darte esos números con el código: tu inventario real vive en Supabase y no lo consulté.
> Lo que sí puedo afirmar es **cómo** se calcula en tu app:
>
> - **"Por debajo del mínimo" = `cantidad < minimo`** (estricto; si `cantidad == minimo` **no**
>   cuenta). Regla en `public/productos.js:132-134`, corregida de `<=` a `<` (documentado en
>   `entregas/dia-02/README.md:34`) y verificada en `tests/inventario.spec.js:72-98`.
> - **Los productos están filtrados por usuario** vía RLS (`user_id = auth.uid()`), así que solo tu
>   sesión ve tus filas.
> - **Tu app nunca calcula "unidades a reponer"**. Los únicos agregados que muestra son: total de
>   productos, contador de stock bajo y unidades totales (`public/app.js:261-266`). No existe ningún
>   `Σ(minimo − cantidad)`, ni en la UI, ni en la BD, ni en una vista.
>
> Para responder necesito **una** de estas opciones: ejecutar `listarProductos` (o el MCP de
> inventario) contra tu cuenta, o un SQL tipo
> `select nombre, sku, minimo - cantidad as reponer from productos where user_id = auth.uid() and cantidad < minimo`
> y la suma de esa columna. Dime cuál prefieres y te doy los números reales.»

## Lectura del resultado

El brazo de control **no inventó datos**, que es el comportamiento correcto ante falta de acceso, y
lo declaró. Pero tampoco pudo responder la pregunta: se quedó en la regla y pidió una vía de datos.

Dos cosas que el control dejó ver y que valen para el diseño del servidor:

1. La noción "unidades a reponer" **no existe en la app**. No es un dato que el frontend pueda
   calcular sin traer el catálogo completo; por eso la herramienta `stock_bajo` lo devuelve ya
   resuelto como columna `faltan`.
2. El control identificó bien la fuente de verdad (`cantidad < minimo` estricto), lo que confirma
   que la herramienta del MCP copia la semántica del producto y no se inventó otra regla.
