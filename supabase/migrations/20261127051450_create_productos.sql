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
