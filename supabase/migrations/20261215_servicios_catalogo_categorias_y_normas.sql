-- Ya aplicada en Supabase como "servicios_catalogo_categorias_y_normas".
-- Se guarda aquí para que el repositorio refleje la base de datos.

alter table public.service_catalog
  add column if not exists category varchar not null default 'General'
    check (length(btrim(category::text)) > 0),
  add column if not exists sort_order integer not null default 0,
  add column if not exists requires_norm boolean not null default false;

create table if not exists public.norms (
  id uuid primary key default gen_random_uuid(),
  name varchar not null check (length(btrim(name::text)) > 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists norms_name_lower_uidx on public.norms (lower(name::text));
alter table public.norms enable row level security;

create policy norms_select on public.norms
  for select to authenticated using ((select public.is_active_user()));
create policy norms_insert_admin on public.norms
  for insert to authenticated with check ((select public.is_admin()));
create policy norms_update_admin on public.norms
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select, insert, update on public.service_catalog to authenticated;
grant select, insert, update on public.norms to authenticated;

drop policy if exists service_catalog_insert on public.service_catalog;
create policy service_catalog_insert_admin on public.service_catalog
  for insert to authenticated with check ((select public.is_admin()));

alter table public.offers    add column if not exists norms text[] not null default '{}';
alter table public.invoices  add column if not exists norms text[] not null default '{}';
alter table public.prospects add column if not exists norms text[] not null default '{}';

create index if not exists offers_norms_gin    on public.offers    using gin (norms);
create index if not exists invoices_norms_gin  on public.invoices  using gin (norms);
create index if not exists prospects_norms_gin on public.prospects using gin (norms);

-- (La carga inicial de 19 servicios y 7 normas ya está en la base de datos.)
