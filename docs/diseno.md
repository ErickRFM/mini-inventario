# Mini Inventario — Diseño técnico del Día 2

## Tecnología y límites

- Node.js 22 y Express para servir la página y los archivos estáticos.
- HTML, CSS y JavaScript en el navegador, sin framework frontend.
- Supabase Auth para registro e inicio de sesión con email y contraseña.
- Supabase Postgres para almacenar productos y aplicar RLS.
- Express no expone un API de negocio ni contiene la clave `service_role`; el navegador usa la clave pública anónima y el JWT del usuario.

## Componentes

| Componente | Responsabilidad | No hace |
| --- | --- | --- |
| Express | Servir `public/`, entregar configuración pública de Supabase y cabeceras de seguridad | No guarda productos ni credenciales privilegiadas |
| Navegador | Renderizar formularios y listado, validar entradas y mostrar errores | No decide autorización de filas |
| Supabase Auth | Autenticar usuarios y emitir/renovar el JWT | No almacena el inventario |
| Postgres + RLS | Guardar productos y limitar cada fila a `auth.uid()` | No confía en validaciones del navegador |

## Flujo general

1. Express entrega el HTML, el JavaScript y la configuración pública de Supabase.
2. El navegador inicia sesión con `signInWithPassword`.
3. Supabase devuelve una sesión y el cliente realiza consultas con el JWT del usuario.
4. Postgres aplica RLS y restricciones antes de devolver o modificar filas.
5. El navegador renderiza el listado y calcula el estado de stock con `cantidad < minimo`.

## Tabla `productos`

| Columna | Tipo | Regla |
| --- | --- | --- |
| `id` | `uuid` | Clave primaria generada por Postgres |
| `user_id` | `uuid` | Referencia a `auth.users(id)`, por defecto `auth.uid()` |
| `nombre` | `text` | Obligatorio, recortado, entre 1 y 120 caracteres |
| `sku` | `text` | Obligatorio, en mayúsculas, entre 1 y 40 caracteres |
| `cantidad` | `integer` | Obligatorio, mayor o igual que cero |
| `minimo` | `integer` | Obligatorio, mayor o igual que cero |
| `created_at` | `timestamptz` | Fecha de creación automática |

Restricciones y políticas previstas:

```sql
create table public.productos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null check (nombre = btrim(nombre) and char_length(nombre) between 1 and 120),
  sku text not null check (sku = upper(sku) and char_length(sku) between 1 and 40),
  cantidad integer not null default 0 check (cantidad >= 0),
  minimo integer not null default 0 check (minimo >= 0),
  created_at timestamptz not null default now()
);

create unique index productos_user_sku_uniq
  on public.productos (user_id, lower(sku));

create index productos_user_created_at_idx
  on public.productos (user_id, created_at desc);

alter table public.productos enable row level security;

revoke all on table public.productos from anon, authenticated;
grant select, insert, update, delete on table public.productos to authenticated;

create policy "productos_propios_select"
  on public.productos for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "productos_propios_insert"
  on public.productos for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "productos_propios_update"
  on public.productos for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "productos_propios_delete"
  on public.productos for delete
  to authenticated
  using ((select auth.uid()) = user_id);
```

La interfaz no ofrece borrar productos, pero la política de `DELETE` queda creada para cumplir el ejercicio del Día 4 y mantener la autorización por propietario.

## Validaciones por capa

| Capa | Qué valida |
| --- | --- |
| HTML/JavaScript | Campos obligatorios, recorte de texto, SKU en mayúsculas, enteros no negativos, cancelación de edición y mensajes de error legibles |
| Supabase Auth | Credenciales válidas y existencia de una sesión vigente |
| RLS de Postgres | Que `user_id` de cada fila coincida con `auth.uid()` para leer, insertar, actualizar o borrar |
| Restricciones de Postgres | Longitudes, formato de SKU, valores enteros no negativos, unicidad de SKU por usuario y fecha automática |
| Express | Entrega de estáticos y configuración pública; no acepta operaciones de inventario ni secretos privilegiados |

La validación del navegador mejora la experiencia, pero nunca sustituye RLS ni las restricciones de la base de datos.

## Estados y errores

- Carga: muestra un estado de carga y no presenta la lista vacía como definitiva.
- Vacío: explica que no hay productos y ofrece registrar uno.
- Stock bajo: marca las filas con `cantidad < minimo` y muestra el conteo.
- Duplicado: traduce el error de unicidad a un mensaje sobre SKU repetido.
- Sin sesión: solicita iniciar sesión y no intenta consultar productos.
- Error de red o consulta: conserva la última vista válida o muestra un error explícito, sin inventar datos.

## Verificación prevista

- Probar las 20 criterios de `docs/requisitos.md`.
- Crear dos usuarios de prueba y demostrar que ninguno puede leer ni modificar filas del otro.
- Intentar inserciones directas con `user_id` ajeno, SKU duplicado, valores negativos y decimales; Postgres debe rechazarlas.
- Comprobar que `cantidad = minimo` no activa stock bajo y que `cantidad < minimo` sí lo hace.
- Revisar que el repositorio y el navegador no reciban una clave `service_role`.
- Verificar con dos usuarios que cada sesión solo lee y modifica sus propias filas.
- Comprobar que `SELECT`, `INSERT`, `UPDATE` y `DELETE` conservan el aislamiento por propietario.

## Correcciones sobre la propuesta inicial

1. **API de Express con clave privilegiada:** la primera propuesta centralizaba todo el CRUD en Express usando `service_role`. Se corrigió para que Express solo sirva la web y el navegador use Supabase con RLS. La razón es reducir superficie de ataque, evitar manejar secretos privilegiados y no agregar una capa de sesión innecesaria.
2. **Regla de stock por igualdad:** la primera propuesta usaba `cantidad <= minimo`. Se corrigió a `cantidad < minimo` porque el requisito dice «por debajo del mínimo»; un producto exactamente en el mínimo no debe alertarse.
3. **Cuentas y borrado:** la propuesta inicial dejaba el alta fuera del MVP y no creaba política de borrado. El Día 4 incorpora registro desde la web y una política `DELETE`, aunque la interfaz no expone esa acción.

## Diagrama de la tabla

```mermaid
erDiagram
  auth.users ||--o{ public.productos : "posee"
  auth.users {
    uuid id PK
  }
  public.productos {
    uuid id PK
    uuid user_id FK
    text nombre
    text sku
    integer cantidad
    integer minimo
    timestamptz created_at
  }
```

## Diagrama de inicio de sesión

```mermaid
sequenceDiagram
  participant U as Usuario
  participant W as Web (Express + JS)
  participant A as Supabase Auth
  participant D as Postgres con RLS
  U->>W: Abre Mini Inventario
  W->>A: signInWithPassword(email, contraseña)
  A-->>W: Sesión y JWT o error
  W->>D: Consulta productos con JWT
  D->>D: Verifica auth.uid() = user_id
  D-->>W: Solo productos del usuario
  W-->>U: Renderiza inventario
```
