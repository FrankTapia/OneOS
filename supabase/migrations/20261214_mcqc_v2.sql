-- Migración MCQC / OS v2 (ejecutar en el SQL Editor de Supabase)

-- 1) País y RUC flexible fuera de Nicaragua (clients)
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS country character varying NOT NULL DEFAULT 'NI';

ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_ruc_check;
ALTER TABLE public.clients
  ADD CONSTRAINT clients_ruc_check CHECK (
    (country = 'NI' AND ruc::text ~ '^[A-Z0-9]{14}$')
    OR (country <> 'NI' AND length(btrim(ruc::text)) > 0)
  );

-- 2) Catálogo normalizado de productos / servicios
CREATE TABLE IF NOT EXISTS public.service_catalog (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL CHECK (length(btrim(name::text)) > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT service_catalog_pkey PRIMARY KEY (id)
);

CREATE UNIQUE INDEX IF NOT EXISTS service_catalog_name_lower_uidx
  ON public.service_catalog (lower(btrim(name::text)));

ALTER TABLE public.service_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "service_catalog_select" ON public.service_catalog;
CREATE POLICY "service_catalog_select" ON public.service_catalog FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "service_catalog_insert" ON public.service_catalog;
CREATE POLICY "service_catalog_insert" ON public.service_catalog FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "service_catalog_update" ON public.service_catalog;
CREATE POLICY "service_catalog_update" ON public.service_catalog FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'));

-- 3) Catálogo de motivos de anulación de facturas
CREATE TABLE IF NOT EXISTS public.void_reasons (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  label character varying NOT NULL CHECK (length(btrim(label::text)) > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT void_reasons_pkey PRIMARY KEY (id)
);

CREATE UNIQUE INDEX IF NOT EXISTS void_reasons_label_lower_uidx
  ON public.void_reasons (lower(btrim(label::text)));

ALTER TABLE public.void_reasons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "void_reasons_select" ON public.void_reasons;
CREATE POLICY "void_reasons_select" ON public.void_reasons FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "void_reasons_admin_write" ON public.void_reasons;
CREATE POLICY "void_reasons_admin_write" ON public.void_reasons FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'));

INSERT INTO public.void_reasons (label) VALUES
  ('Error de impresión'),
  ('Cancelada por cliente'),
  ('Error en datos fiscales')
ON CONFLICT DO NOTHING;

-- 4) Facturas anuladas + país + servicio
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS country character varying NOT NULL DEFAULT 'NI',
  ADD COLUMN IF NOT EXISTS status character varying NOT NULL DEFAULT 'emitida',
  ADD COLUMN IF NOT EXISTS voided_date date,
  ADD COLUMN IF NOT EXISTS void_reason text,
  ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.service_catalog(id);

ALTER TABLE public.invoices
  ALTER COLUMN ruc DROP NOT NULL,
  ALTER COLUMN legal_name DROP NOT NULL,
  ALTER COLUMN concept DROP NOT NULL;

ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_ruc_check;
ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_legal_name_check;
ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_concept_check;
ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_status_check;
ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_coherence_check;

ALTER TABLE public.invoices
  ADD CONSTRAINT invoices_status_check CHECK (status IN ('emitida', 'anulada')),
  ADD CONSTRAINT invoices_coherence_check CHECK (
    (
      status = 'emitida'
      AND ruc IS NOT NULL AND length(btrim(ruc::text)) > 0
      AND ((country = 'NI' AND ruc::text ~ '^[A-Z0-9]{14}$') OR country <> 'NI')
      AND legal_name IS NOT NULL AND length(btrim(legal_name::text)) > 0
      AND concept IS NOT NULL AND length(btrim(concept)) > 0
      AND voided_date IS NULL
    )
    OR (
      status = 'anulada'
      AND subtotal_nio = 0
      AND ruc IS NULL
      AND legal_name IS NULL
      AND concept IS NULL
      AND client_id IS NULL
      AND voided_date IS NOT NULL
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS invoices_company_number_uidx
  ON public.invoices (company, lower(btrim(invoice_number::text)));

-- 5) Servicio en ofertas
ALTER TABLE public.offers
  ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.service_catalog(id);

-- 6) Prospectos (con nombre, apellido y área/departamento del contacto)
CREATE TABLE IF NOT EXISTS public.prospects (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  company_name character varying NOT NULL CHECK (length(btrim(company_name::text)) > 0),
  country character varying NOT NULL DEFAULT 'NI',
  contact_first_name character varying,
  contact_last_name character varying,
  contact_department character varying NOT NULL DEFAULT 'administracion'
    CHECK (contact_department::text = ANY (ARRAY['contabilidad','RRHH','tesoreria','compras','tecnico','administracion']::text[])),
  email character varying,
  whatsapp character varying CHECK (whatsapp IS NULL OR whatsapp::text ~ '^\+[1-9][0-9]{7,14}$'),
  owner character varying,
  service_id uuid REFERENCES public.service_catalog(id),
  status character varying NOT NULL DEFAULT 'nuevo' CHECK (status IN ('nuevo', 'contactado', 'calificado', 'descartado')),
  notes text,
  client_id uuid REFERENCES public.clients(id),
  offer_id uuid REFERENCES public.offers(id),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT prospects_pkey PRIMARY KEY (id)
);

ALTER TABLE public.prospects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "prospects_all_auth" ON public.prospects;
CREATE POLICY "prospects_all_auth" ON public.prospects FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 7) Clientes de Improve (suscripción anual + pagos + referencia de factura)
CREATE TABLE IF NOT EXISTS public.improve_accounts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id),
  plan_name character varying NOT NULL DEFAULT 'Licencia Anual Improve',
  annual_fee_usd numeric NOT NULL DEFAULT 0 CHECK (annual_fee_usd >= 0),
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  renewal_date date NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '1 year')::date,
  payment_status character varying NOT NULL DEFAULT 'pendiente' CHECK (payment_status IN ('pagado', 'pendiente')),
  paid_date date,
  invoice_id uuid REFERENCES public.invoices(id),
  invoice_number character varying,
  access_url text CHECK (access_url IS NULL OR access_url ~* '^https?://'),
  login_user character varying,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT improve_accounts_pkey PRIMARY KEY (id)
);

ALTER TABLE public.improve_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "improve_accounts_all_auth" ON public.improve_accounts;
CREATE POLICY "improve_accounts_all_auth" ON public.improve_accounts FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.improve_credentials (
  account_id uuid PRIMARY KEY REFERENCES public.improve_accounts(id) ON DELETE CASCADE,
  secret_encrypted text NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.improve_credentials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "improve_creds_admin_only" ON public.improve_credentials;
CREATE POLICY "improve_creds_admin_only" ON public.improve_credentials FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'));

-- 8) Usuarios (correo y estado activo)
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS email character varying,
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
