-- Ya aplicada en Supabase como "servicios_catalogo_categorias_y_normas".
-- Se guarda aquí para que el repositorio refleje la base de datos.

-- 1) Catálogo de servicios: categoría, orden y marcador de "lleva norma"
alter table public.service_catalog
  add column if not exists category varchar not null default 'General'
    check (length(btrim(category::text)) > 0),
  add column if not exists sort_order integer not null default 0,
  add column if not exists requires_norm boolean not null default false;

comment on column public.service_catalog.category is 'Agrupación del servicio (Auditorías, Implementación, Capacitación, EOS, Improve). Texto libre administrable.';
comment on column public.service_catalog.requires_norm is 'Si es true, al elegir este servicio en ofertas, facturas y prospectos se muestra el selector de normas (una o varias).';
comment on column public.service_catalog.sort_order is 'Orden de aparición dentro de la lista. Menor = primero.';

-- 2) Normas administrables desde Admin
create table if not exists public.norms (
  id uuid primary key default gen_random_uuid(),
  name varchar not null check (length(btrim(name::text)) > 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists norms_name_lower_uidx on public.norms (lower(name::text));
comment on table public.norms is 'Normas que se pueden marcar en ofertas, facturas y prospectos. Para quitar una se desactiva (active = false), no se borra: los registros guardan el nombre como texto.';

alter table public.norms enable row level security;

create policy norms_select on public.norms
  for select to authenticated using ((select public.is_active_user()));
create policy norms_insert_admin on public.norms
  for insert to authenticated with check ((select public.is_admin()));
create policy norms_update_admin on public.norms
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- 3) Permisos de tabla (antes service_catalog no tenía SELECT/INSERT/UPDATE para authenticated)
grant select, insert, update on public.service_catalog to authenticated;
grant select, insert, update on public.norms to authenticated;

-- 4) Solo el admin crea servicios (antes cualquier usuario activo)
drop policy if exists service_catalog_insert on public.service_catalog;
create policy service_catalog_insert_admin on public.service_catalog
  for insert to authenticated with check ((select public.is_admin()));

-- 5) Normas elegidas en cada registro (una o varias, guardadas como nombre)
alter table public.offers    add column if not exists norms text[] not null default '{}';
alter table public.invoices  add column if not exists norms text[] not null default '{}';
alter table public.prospects add column if not exists norms text[] not null default '{}';

comment on column public.offers.norms    is 'Normas de la oferta (ej. {ISO 9001,ISO 14001}). Vacío si el servicio no lleva norma.';
comment on column public.invoices.norms  is 'Normas facturadas (ej. {ISO 9001,ISO 14001}). Vacío si el servicio no lleva norma.';
comment on column public.prospects.norms is 'Normas de interés del prospecto. Vacío si el servicio no lleva norma.';

create index if not exists offers_norms_gin    on public.offers    using gin (norms);
create index if not exists invoices_norms_gin  on public.invoices  using gin (norms);
create index if not exists prospects_norms_gin on public.prospects using gin (norms);

-- 6) Carga inicial: 19 servicios
insert into public.service_catalog (name, category, sort_order, requires_norm) values
  ('Auditoría diagnóstico',                    'Auditorías',     10, true),
  ('Auditoría interna',                        'Auditorías',     20, true),
  ('Auditoría de certificación',               'Auditorías',     30, true),
  ('Auditoría de seguimiento',                 'Auditorías',     40, true),
  ('Auditoría de recertificación',             'Auditorías',     50, true),
  ('Auditoría de proveedores',                 'Auditorías',     60, true),
  ('Implementación',                           'Implementación', 110, true),
  ('Cierre de brechas',                        'Implementación', 120, true),
  ('Capacitación en norma',                    'Capacitación',   210, true),
  ('Formación de auditores internos',          'Capacitación',   220, true),
  ('Buenas Prácticas de Manufactura (BPM)',    'Capacitación',   230, false),
  ('Gestión por procesos',                     'Capacitación',   240, false),
  ('Acciones correctivas y mejora continua',   'Capacitación',   250, false),
  ('Cultura de calidad e inocuidad',           'Capacitación',   260, false),
  ('Implementación EOS',                       'EOS',            310, false),
  ('Reuniones Nivel 10',                       'EOS',            320, false),
  ('Licencia Improve anual',                   'Improve',        410, false),
  ('Implementación Improve',                   'Improve',        420, false),
  ('Soporte Improve',                          'Improve',        430, false);

-- 7) Carga inicial: normas
insert into public.norms (name, sort_order) values
  ('ISO 9001', 10), ('ISO 14001', 20), ('ISO 45001', 30), ('ISO 19011', 40),
  ('FSSC 22000', 50), ('HACCP', 60), ('Otra', 99);
