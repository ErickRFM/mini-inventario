# Mini Inventario — Requisitos del Día 2

## Alcance

Mini Inventario es una web para que una persona autenticada registre sus productos, consulte sus existencias y detecte los productos por debajo del mínimo.

## Decisiones de producto

- Cada usuario tiene un inventario privado e independiente; no hay espacios compartidos ni roles.
- El acceso usa email y contraseña de Supabase Auth. La web permite crear una cuenta y los usuarios de prueba también pueden aprovisionarse en Supabase.
- El SKU se recorta, se convierte a mayúsculas y debe ser único dentro del inventario de cada usuario.
- `cantidad` y `minimo` son números enteros mayores o iguales que cero.
- Un producto está por debajo del mínimo solo cuando `cantidad < minimo`; la igualdad no cuenta como stock bajo.
- El MVP no incluye borrar productos, importar archivos, categorías, proveedores ni múltiples almacenes.

## Preguntas de planeación resueltas

| Pregunta | Decisión para el MVP |
| --- | --- |
| ¿Los usuarios comparten inventario? | No. Cada usuario ve y modifica solo sus productos. |
| ¿Cómo se crean las cuentas? | Desde el formulario de registro de la web o aprovisionándolas en Supabase; los usuarios de prueba se crean confirmados manualmente. |
| ¿Qué pasa con dos SKU iguales? | Se rechaza el segundo dentro del mismo usuario, sin importar mayúsculas o minúsculas. |
| ¿Se pueden editar todos los campos? | En este MVP solo se actualiza la cantidad; nombre, SKU y mínimo se definen al registrar. |
| ¿Cuándo se alerta por stock bajo? | Cuando `cantidad < minimo`, no cuando son iguales. |

## Historias de usuario

### HU-01 — Iniciar sesión

Como usuario registrado, quiero iniciar sesión con email y contraseña para acceder a mi inventario privado.

Criterios de aceptación:

- [ ] Dado un usuario registrado, cuando introduce credenciales válidas, entonces se establece la sesión y se muestra la vista de inventario.
- [ ] Dado un email o contraseña inválidos, cuando intenta iniciar sesión, entonces se muestra un error claro y no se muestra ningún producto.
- [ ] Dado un usuario sin sesión, cuando recarga la página, entonces no puede leer productos y se le solicita iniciar sesión.
- [ ] Dado un usuario autenticado, cuando cierra la sesión, entonces se elimina el acceso y vuelve a mostrarse el formulario de inicio de sesión.

### HU-02 — Registrar un producto

Como usuario autenticado, quiero registrar un producto con nombre, SKU, cantidad y cantidad mínima para incorporarlo a mi inventario.

Criterios de aceptación:

- [ ] Dado el formulario de registro, cuando falta nombre, SKU, cantidad o mínimo, entonces no se envía el producto y se señala el campo faltante.
- [ ] Dado una cantidad o un mínimo negativo o decimal, cuando intenta guardar, entonces se rechaza el registro y se explica que debe ser un entero no negativo.
- [ ] Dado un SKU ya usado por el usuario, cuando intenta registrar otro producto, entonces se rechaza por duplicado aunque cambien las mayúsculas o minúsculas.
- [ ] Dado datos válidos, cuando confirma el registro, entonces el producto se guarda una sola vez y aparece en su listado con los cuatro datos y su estado de stock.

### HU-03 — Consultar el inventario

Como usuario autenticado, quiero ver la lista de mis productos para revisar sus existencias actuales.

Criterios de aceptación:

- [ ] Dado un usuario con productos, cuando abre el inventario, entonces ve nombre, SKU, cantidad y mínimo de cada producto propio.
- [ ] Dado un usuario sin productos, cuando abre el inventario, entonces ve un estado vacío claro y la opción de registrar un producto.
- [ ] Dado otro usuario con productos propios, cuando el usuario actual consulta el inventario, entonces la consulta no devuelve ni muestra productos del otro usuario.
- [ ] Dado un error de consulta, cuando falla la carga, entonces se muestra un mensaje de error y no se presentan datos incompletos como si fueran correctos.

### HU-04 — Actualizar existencias

Como usuario autenticado, quiero actualizar la cantidad de un producto para reflejar entradas o salidas de stock.

Criterios de aceptación:

- [ ] Dado un producto propio, cuando el usuario edita su cantidad, entonces puede guardar un nuevo valor entero mayor o igual que cero.
- [ ] Dado un valor negativo o decimal, cuando intenta guardar la cantidad, entonces se rechaza y se conserva el valor anterior.
- [ ] Dado una edición cancelada, cuando el usuario descarta los cambios, entonces la cantidad mostrada no cambia.
- [ ] Dado una cantidad guardada correctamente, cuando recarga la página, entonces el listado muestra el nuevo valor y su estado de stock recalculado.

### HU-05 — Detectar productos por debajo del mínimo

Como usuario autenticado, quiero identificar los productos cuya cantidad está por debajo del mínimo para poder reponerlos.

Criterios de aceptación:

- [ ] Dado un producto con `cantidad < minimo`, cuando se muestra el inventario, entonces el producto se marca visualmente como stock bajo.
- [ ] Dado productos con stock bajo, cuando se carga el inventario, entonces se muestra la cantidad de productos que cumplen esa condición.
- [ ] Dado un producto con `cantidad = minimo`, cuando se evalúa su estado, entonces no se marca como stock bajo.
- [ ] Dado un producto que pasa a estar por debajo del mínimo tras actualizar su cantidad, cuando se guarda el cambio, entonces su marca y el conteo de stock bajo se actualizan.
