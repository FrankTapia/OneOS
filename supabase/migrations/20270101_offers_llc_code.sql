-- Agrega y protege el código interno opcional de LL-C en public.offers:
-- siempre numérico de exactamente 7 dígitos (ej. 5050331) y único (sin duplicados).

alter table public.offers
  add column if not exists llc_code varchar(30);

update public.offers
  set llc_code = null
  where llc_code is not null and length(btrim(llc_code)) = 0;

alter table public.offers
  drop constraint if exists offers_llc_code_format_check;

alter table public.offers
  add constraint offers_llc_code_format_check
  check (llc_code is null or llc_code ~ '^[0-9]{7}$');

drop index if exists public.offers_llc_code_idx;
drop index if exists public.offers_llc_code_unique_idx;

create unique index offers_llc_code_unique_idx
  on public.offers (llc_code)
  where llc_code is not null;

comment on column public.offers.llc_code is
  'Código interno opcional de LL-C: exactamente 7 dígitos numéricos y único (ej. 5050331).';
