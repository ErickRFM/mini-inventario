-- Incidento #15: dos filas del mismo usuario podian llevar el mismo SKU una vez ignorados los
-- espacios del final. El check exigia `sku = upper(sku)`, pero upper() no recorta, y el indice unico
-- comparaba `lower(sku)`, que tampoco recorta; asi que 'ABC', 'ABC ' y 'ABC  ' convivian.
-- La app no puede crear el problema porque normalizarSku() recorta al escribir y al leer, pero la API
-- si lo permite: cualquier importacion, cliente movil o integracion futura lo dispara. La proteccion
-- tenia que existir en la base, no solo en el navegador.

begin;

-- 1) Revisar las filas incorrectas antes de tocar nada. Si recortar el SKU hiciera colisionar dos
--    filas del mismo usuario, la migracion aborta a proposito: no decidimos nosotros que SKU se pierde.
do $$
declare
  grupos integer;
begin
  select count(*) into grupos from (
    select user_id, lower(btrim(sku)) as clave
    from public.productos
    group by user_id, lower(btrim(sku))
    having count(*) > 1
  ) duplicados;
  if grupos > 0 then
    raise exception
      'abortado: % grupos de filas comparten SKU al recortarlo; hay que decidir cuales se quedan '
      'antes de aplicar esta migracion', grupos;
  end if;
end $$;

-- 2) Normalizar lo que ya existe. Con cero colisiones (paso 1) esta escritura no puede romper el
--    indice unico. En el stack local del Dia 10 affecto 0 filas porque no habia datos sucios: el
--    paso existe para que la migracion sea aplicable sobre una base con el incidente ya materializado.
update public.productos
   set sku = btrim(sku)
 where sku <> btrim(sku);

-- 3) Endurecer la regla. ADD CONSTRAINT valida las filas existentes, asi que si quedara alguna sin
--    recortar la migracion fallaria aqui en lugar de dejar la puerta abierta.
alter table public.productos
  drop constraint productos_sku_check;

alter table public.productos
  add constraint productos_sku_check
  check (sku = btrim(sku) and sku = upper(sku) and char_length(sku) between 1 and 40);

commit;

-- Comprobacion despues de aplicar (no forma parte de la migracion):
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--    where conrelid = 'public.productos'::regclass and conname = 'productos_sku_check';
--   select count(*) from public.productos where sku <> btrim(sku);  -- debe dar 0
