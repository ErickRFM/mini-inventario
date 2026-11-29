# Mini Inventario — Día 4: Supabase

## Estado no verificado

- La migración **no se ha aplicado** a un proyecto Supabase.
- El MCP operativo limitado al proyecto y su OAuth siguen pendientes; el plugin disponible es documental.
- No se han creado los dos usuarios confirmados ni comprobado el aislamiento real.
- No hay capturas de las dos sesiones.
- Corrección de esta bitácora el 29-11-2026: decía «ni pull request de este día». Ya no es cierto.
  El PR **[#9](https://github.com/ErickRFM/mini-inventario/pull/9)** (`dia-04-supabase` → `dia-03-web`)
  se abrió el 29 de noviembre al construir la pila de ramas, después de redactar esta página. Lo que
  sigue sin abrirse es la evidencia, no el PR: el #9 no tiene checks porque `.github/workflows/ci.yml`
  se agregó el Día 6 y no está en este head.

## Implementación local preparada

- Rama: `dia-04-supabase`, basada en `dia-03-web`.
- `public/productos.js` usa consultas asíncronas a Supabase y ya no usa `localStorage`.
- `public/auth.js` añade registro, inicio y cierre de sesión.
- `public/app.js` muestra el inventario solo con sesión, limpia los datos al salir y descarta respuestas de renderizado obsoletas.
- `server.js` entrega configuración pública en `/config.js`, rechaza secretos y llaves `service_role`, y sirve el paquete UMD en `/vendor/supabase.js`.
- `.env.example` no contiene valores.
- `supabase/migrations/20261127051450_create_productos.sql` contiene la tabla, índices, permisos explícitos de Data API, RLS y políticas `SELECT/INSERT/UPDATE/DELETE` por propietario. El archivo está preparado, no ejecutado.

## Prompts clave

1. «Usa el MCP de Supabase solo en este proyecto y sigue las skills supabase y supabase-postgres-best-practices. Crea una migración con la tabla productos según docs/diseno.md. Activa Row Level Security y crea políticas para que cada usuario solo pueda leer, crear, editar y borrar sus propios productos. Muéstrame el SQL antes de aplicarlo.»
2. «Cambia public/productos.js para usar Supabase en lugar de localStorage. Agrega registro e inicio de sesión con correo y contraseña. Lee SUPABASE_URL y SUPABASE_KEY del archivo .env y entrégalas al navegador desde la ruta /config.js. Usa solo la llave publishable o anon, nunca la service_role. Crea un .env.example sin valores.»
3. «Entra con cada usuario y confirma que ninguno ve los productos del otro. Toma una captura de cada sesión. Comprueba que .env no se sube y abre el pull request.»

## Error de la IA y corrección

**Error:** el primer diseño servía el paquete UMD en `/supabase.js`, la misma ruta que el nuevo módulo ES `public/supabase.js`. El navegador habría recibido el paquete en lugar del módulo de inicialización.

**Detección:** revisión de las rutas de Express y de las importaciones de `public/app.js` antes de la prueba visual.

**Corrección:** el paquete se sirve en `/vendor/supabase.js`; `/supabase.js` queda reservado para el módulo. La prueba de rutas comprueba ambos contenidos por separado.

## Herramientas aprobadas o rechazadas

- **Aprobada:** instalación de la dependencia de proyecto `@supabase/supabase-js@2.119.2`, fijada en `package.json` y `package-lock.json`.
- **No ejecutada:** instalación del CLI de Supabase. No estaba disponible y no se instaló software adicional sin autorización.
- **No aprobada ni ejecutada:** aplicación de SQL o creación de usuarios sin un MCP de proyecto autenticado y revisión del SQL.

## Comprobaciones ejecutadas

- `node --check server.js && node --check public/app.js && node --check public/auth.js && node --check public/productos.js && node --check public/supabase.js`: correcto.
- `npm test`: **36/36 pruebas superadas**.
- `npm audit --omit=dev`: **0 vulnerabilidades**.
- `git diff --check`: sin errores de whitespace.
- `git check-ignore -v .env .env.production .env.local`: las tres rutas están ignoradas. Además, `.env` no existe localmente ni está versionado.
- Navegador integrado en `http://127.0.0.1:3001/`: cargó la vista de autenticación y mostró «Supabase no está configurado en este servidor»; **0 errores y 0 advertencias** en consola. Se comprobó que `supabase.createClient` está disponible, que los scripts cargados son `/vendor/supabase.js`, `/config.js` y `/app.js`, y que no hay IDs duplicados. No se realizaron capturas porque el panel visible del navegador no estaba disponible.

## Revisión independiente y correcciones

Una revisión de solo lectura detectó cinco problemas antes de la verificación en la nube:

1. Al cambiar de usuario sin pasar por una sesión nula, el inventario anterior podía seguir visible bajo el nuevo correo. Ahora se identifica al usuario, se limpia la vista y se incrementa una generación de sesión.
2. Los borradores del formulario podían sobrevivir al cierre de sesión. Ahora se restablecen el formulario y sus errores al salir o cambiar de identidad.
3. Una inserción o actualización en curso podía completarse después del cambio de cuenta y mostrar datos anteriores. Ahora se descarta su resultado si cambió la generación de sesión, incluso después del renderizado posterior.
4. Un correo sin confirmar con HTTP 400 se informaba como credenciales incorrectas. Ahora los códigos específicos se procesan antes del fallback HTTP.
5. El SKU se validaba antes de convertir determinados caracteres Unicode a mayúsculas. Ahora se convierte primero y después se comprueban los 40 caracteres que exige Postgres.

Las pruebas ampliadas también detectaron que una contraseña vacía podía enviarse en el inicio de sesión; quedó rechazada antes de llamar a Supabase. Las transiciones reales entre dos usuarios siguen pendientes de comprobar en el navegador con el proyecto conectado.

## Pendiente para completar el día

1. Conectar el MCP al Project Ref correcto y conservar aprobación manual.
2. Revisar y aplicar la migración; verificar tabla, permisos, RLS y políticas en el proyecto real.
3. Configurar `.env` local solo con `SUPABASE_URL` y una llave publishable o anon.
4. Crear dos usuarios confirmados y productos distintos para cada uno.
5. Comprobar aislamiento en lectura y actualización; tomar una captura real de cada sesión.
6. Añadir las capturas a esta bitácora y confirmar que `.env` no está versionado. El pull request ya
   está abierto (#9); falta la evidencia de nube, no la revisión.
