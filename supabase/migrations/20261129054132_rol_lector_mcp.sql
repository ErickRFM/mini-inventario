-- Rol de solo lectura para el servidor MCP del inventario (Día 8).
--
-- El servidor no recibe la llave de servicio ni un SQL libre: entra a Postgres con este rol,
-- que solo puede hacer SELECT sobre productos. La cantidad de filas la decide la política RLS,
-- no el código del servidor. Sin bypass de RLS y sin heredancia de otros roles.
--
-- IMPORTANTE: el rol queda LOGIN pero SIN contraseña. Tal cual, nadie puede conectar con él;
-- la contraseña se pone aparte, fuera de git, con el comando que está al final del archivo.
-- No se pone `nologin` porque el servidor MCP abre una conexión TCP directa y un rol sin LOGIN
-- no puede autenticarse.
create role inventario_lector login nobypassrls noinherit connection limit 5;

grant usage on schema public to inventario_lector;
grant select on table public.productos to inventario_lector;

-- El servidor fija el GUC app.user_id con el id del usuario cuya vista está sirviendo.
-- current_setting(..., true) devuelve NULL si nadie lo fijó, y user_id = NULL no coincide con
-- ninguna fila: el rol queda sin acceso hasta que se le diga qué usuario atiende.
create policy "productos_lector_usuario"
  on public.productos for select
  to inventario_lector
  using (user_id = current_setting('app.user_id', true)::uuid);

-- Paso fuera de git, una sola vez, con la contraseña generada localmente:
--   openssl rand -hex 16
--   psql ... -c "alter role inventario_lector password '<lo que devolvió openssl>'"
-- y el mismo valor va al .env como MCP_DB_PASSWORD.
--
-- Verificación de que quedó como se probó (rolcanlogin t, rolbypassrls f, tiene_password t):
--   select rolname, rolcanlogin, rolbypassrls, (rolpassword is not null) as tiene_password
--   from pg_authid where rolname = 'inventario_lector';
