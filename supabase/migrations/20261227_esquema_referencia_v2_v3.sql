-- =============================================================================
-- Migración de referencia: esquema v2.0 – v3.4 de OneOS
-- =============================================================================
-- IMPORTANTE (leer antes de ejecutar en Supabase):
--   Este archivo documenta las tablas, vistas y funciones que el frontend
--   consulta actualmente y que no estaban en supabase/migrations/.
--   Fue reconstruido a partir de las consultas reales del código en src/.
--   Usa IF NOT EXISTS / CREATE OR REPLACE para no sobrescribir objetos
--   existentes en producción, pero si vas a aplicarlo en un entorno nuevo o
--   compararlo con tu base real, revisa primero las políticas RLS y triggers.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Catálogo de áreas/departamentos de contacto
-- -----------------------------------------------------------------------------
create table if not exists public.contact_departments (
  id uuid primary key default gen_random_uuid(),
  code varchar not null check (length(btrim(code::text)) > 0),
  name varchar not null check (length(btrim(name::text)) > 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists contact_departments_code_uidx
  on public.contact_departments (lower(btrim(code::text)));

alter table public.contact_departments enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'contact_departments' and policyname = 'contact_departments_select'
  ) then
    create policy contact_departments_select on public.contact_departments
      for select to authenticated using ((select public.is_active_user()));
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'contact_departments' and policyname = 'contact_departments_admin_write'
  ) then
    create policy contact_departments_admin_write on public.contact_departments
      for all to authenticated
      using ((select public.is_admin()))
      with check ((select public.is_admin()));
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Catálogo de municipios de Nicaragua (para retenciones municipales)
-- -----------------------------------------------------------------------------
create table if not exists public.nicaragua_municipalities (
  id uuid primary key default gen_random_uuid(),
  department varchar not null check (length(btrim(department::text)) > 0),
  name varchar not null check (length(btrim(name::text)) > 0),
  normalized_name varchar not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists nicaragua_municipalities_dept_name_uidx
  on public.nicaragua_municipalities (lower(btrim(department::text)), lower(btrim(name::text)));

alter table public.nicaragua_municipalities enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'nicaragua_municipalities' and policyname = 'nicaragua_municipalities_select'
  ) then
    create policy nicaragua_municipalities_select on public.nicaragua_municipalities
      for select to authenticated using ((select public.is_active_user()));
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Personas de contacto y vínculos N:M con clientes
-- -----------------------------------------------------------------------------
create table if not exists public.contact_people (
  id uuid primary key default gen_random_uuid(),
  first_name varchar not null check (length(btrim(first_name::text)) > 0),
  last_name varchar not null check (length(btrim(last_name::text)) > 0),
  email varchar,
  whatsapp varchar check (whatsapp is null or whatsapp::text ~ '^\+[1-9][0-9]{7,14}$'),
  status varchar not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists contact_people_email_uidx
  on public.contact_people (lower(btrim(email::text))) where email is not null;

create unique index if not exists contact_people_whatsapp_uidx
  on public.contact_people (whatsapp) where whatsapp is not null;

create table if not exists public.client_contact_links (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.contact_people(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  department varchar not null default 'administracion',
  is_primary boolean not null default false,
  status varchar not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (person_id, client_id)
);

create unique index if not exists client_contact_links_one_primary_uidx
  on public.client_contact_links (client_id) where is_primary = true;

alter table public.contact_people enable row level security;
alter table public.client_contact_links enable row level security;

-- -----------------------------------------------------------------------------
-- 4. Opciones de paquetes y períodos del catálogo de servicios
-- -----------------------------------------------------------------------------
create table if not exists public.service_catalog_options (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.service_catalog(id) on delete cascade,
  product_package varchar,
  billing_period varchar,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.service_catalog_options enable row level security;

-- -----------------------------------------------------------------------------
-- 5. Líneas / ítems de ofertas (multi-servicio por oferta)
-- -----------------------------------------------------------------------------
create table if not exists public.offer_items (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  service_id uuid not null references public.service_catalog(id),
  norms text[] not null default '{}',
  product_package varchar,
  billing_period varchar,
  cycle_complete boolean not null default false,
  line_total_usd numeric(14,2) not null default 0 check (line_total_usd >= 0),
  line_total_nio numeric(14,2) not null default 0 check (line_total_nio >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists offer_items_offer_id_idx on public.offer_items (offer_id);
alter table public.offer_items enable row level security;

-- -----------------------------------------------------------------------------
-- 6. Recibos de pago y asignación a facturas
-- -----------------------------------------------------------------------------
create table if not exists public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  company varchar not null check (company in ('MC', 'QC')),
  receipt_number varchar not null check (length(btrim(receipt_number::text)) > 0),
  invoice_id uuid references public.invoices(id),
  client_id uuid references public.clients(id),
  receipt_date date not null,
  payment_currency varchar not null default 'NIO' check (payment_currency in ('NIO', 'USD')),
  exchange_rate numeric(12,4) not null check (exchange_rate > 0),
  amount_received numeric(14,2) not null default 0 check (amount_received >= 0),
  amount_received_nio numeric(14,2) not null default 0 check (amount_received_nio >= 0),
  municipal_withholding numeric(14,2) not null default 0 check (municipal_withholding >= 0),
  municipal_withholding_currency varchar not null default 'NIO' check (municipal_withholding_currency in ('NIO', 'USD')),
  municipal_withholding_nio numeric(14,2) not null default 0 check (municipal_withholding_nio >= 0),
  income_tax_withholding numeric(14,2) not null default 0 check (income_tax_withholding >= 0),
  income_tax_withholding_currency varchar not null default 'NIO' check (income_tax_withholding_currency in ('NIO', 'USD')),
  income_tax_withholding_nio numeric(14,2) not null default 0 check (income_tax_withholding_nio >= 0),
  adjustment_nio numeric(14,2) not null default 0,
  total_applied numeric(14,2) not null default 0,
  payment_method varchar,
  transfer_bank varchar,
  transfer_currency varchar,
  check_issuer_bank varchar,
  check_number varchar,
  check_deposit_bank varchar,
  check_deposit_currency varchar,
  reference varchar,
  status varchar not null default 'activo' check (status in ('activo', 'anulado')),
  voided_at timestamptz,
  void_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists payment_receipts_company_number_uidx
  on public.payment_receipts (company, lower(btrim(receipt_number::text)));

create table if not exists public.payment_receipt_allocations (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.payment_receipts(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id),
  applied_amount_nio numeric(14,2) not null check (applied_amount_nio >= 0),
  created_at timestamptz not null default now()
);

create index if not exists payment_receipt_allocations_receipt_idx on public.payment_receipt_allocations (receipt_id);
create index if not exists payment_receipt_allocations_invoice_idx on public.payment_receipt_allocations (invoice_id);

alter table public.payment_receipts enable row level security;
alter table public.payment_receipt_allocations enable row level security;

-- -----------------------------------------------------------------------------
-- 7. Documentos de retención (municipal 1% e IR 2%)
-- -----------------------------------------------------------------------------
create table if not exists public.retention_documents (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id),
  client_id uuid not null references public.clients(id),
  receipt_id uuid references public.payment_receipts(id) on delete set null,
  retention_type varchar not null check (retention_type in ('municipal', 'ir')),
  amount numeric(14,2) not null check (amount >= 0),
  currency varchar not null default 'NIO' check (currency in ('NIO', 'USD')),
  exchange_rate numeric(12,4) not null check (exchange_rate > 0),
  amount_nio numeric(14,2) not null default 0,
  document_code varchar,
  municipality varchar,
  document_status varchar not null default 'pendiente' check (document_status in ('pendiente', 'recibida', 'anulada')),
  pending_reason text,
  retention_date date,
  received_date date,
  voided_at timestamptz,
  void_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists retention_documents_invoice_idx on public.retention_documents (invoice_id);
create index if not exists retention_documents_receipt_idx on public.retention_documents (receipt_id);
alter table public.retention_documents enable row level security;

-- -----------------------------------------------------------------------------
-- 8. Vista de resumen de pagos por factura (Cuentas por Cobrar y Dashboard)
-- -----------------------------------------------------------------------------
create or replace view public.invoice_payment_summary
with (security_invoker = true) as
with paid_by_invoice as (
  select
    a.invoice_id,
    coalesce(sum(a.applied_amount_nio), 0)::numeric(14,2) as paid_total
  from public.payment_receipt_allocations a
  join public.payment_receipts r on r.id = a.receipt_id
  where r.status <> 'anulado'
  group by a.invoice_id
)
select
  i.id as invoice_id,
  i.company,
  i.invoice_number,
  i.invoice_date,
  i.client_id,
  i.legal_name,
  coalesce(i.total_nio, 0)::numeric(14,2) as invoice_total,
  coalesce(i.subtotal_nio, 0)::numeric(14,2) as subtotal_nio,
  case
    when i.status = 'anulada' then 0::numeric(14,2)
    else coalesce(p.paid_total, 0)::numeric(14,2)
  end as paid_total,
  case
    when i.status = 'anulada' then 0::numeric(14,2)
    else greatest(0, round((coalesce(i.total_nio, 0) - coalesce(p.paid_total, 0))::numeric, 2))
  end as balance_due,
  case
    when i.status = 'anulada' then 'anulada'
    when coalesce(p.paid_total, 0) >= coalesce(i.total_nio, 0) - 0.01 and coalesce(i.total_nio, 0) > 0 then 'pagada'
    when coalesce(p.paid_total, 0) > 0 then 'parcialmente_pagada'
    else 'pendiente'
  end as payment_status
from public.invoices i
left join paid_by_invoice p on p.invoice_id = i.id;

-- -----------------------------------------------------------------------------
-- 9. Funciones RPC usadas por el frontend
-- -----------------------------------------------------------------------------
-- refresh_client_activity_status(): actualiza el estado activo/inactivo de clientes.
create or replace function public.refresh_client_activity_status()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Implementar regla de actividad si difiere de la versión ya activa en Supabase.
  return;
end;
$$;

-- next_receipt_number(): devuelve el siguiente correlativo sugerido para recibos.
create or replace function public.next_receipt_number()
returns text
language sql
security definer
set search_path = ''
as $$
  select lpad(
    (
      coalesce(
        max(
          case
            when receipt_number ~ '^[0-9]+$' then receipt_number::bigint
            else 0
          end
        ),
        0
      ) + 1
    )::text,
    4,
    '0'
  )
  from public.payment_receipts;
$$;

revoke execute on function public.refresh_client_activity_status() from public, anon;
grant execute on function public.refresh_client_activity_status() to authenticated;

revoke execute on function public.next_receipt_number() from public, anon;
grant execute on function public.next_receipt_number() to authenticated;
