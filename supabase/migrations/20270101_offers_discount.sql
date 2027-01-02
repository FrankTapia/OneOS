-- Descuento opcional en ofertas (porcentaje o monto fijo en USD / C$).
-- offers.subtotal_usd sigue representando el "Subtotal con descuento" (base imponible)
-- para que IVA, totales, Dashboard, Proyectos y futura conexión con Facturación
-- trabajen siempre sobre el monto neto real.

alter table public.offers
  add column if not exists discount_type varchar(10),
  add column if not exists discount_value numeric(14,4),
  add column if not exists discount_amount_usd numeric(14,2) not null default 0,
  add column if not exists discount_amount_nio numeric(14,2) not null default 0;

alter table public.offers
  drop constraint if exists offers_discount_type_check;

alter table public.offers
  add constraint offers_discount_type_check
  check (discount_type is null or discount_type in ('percent', 'usd', 'nio'));

alter table public.offers
  drop constraint if exists offers_discount_nonneg_check;

alter table public.offers
  add constraint offers_discount_nonneg_check
  check (
    (discount_value is null or discount_value >= 0)
    and discount_amount_usd >= 0
    and discount_amount_nio >= 0
  );

alter table public.offers
  drop constraint if exists offers_discount_percent_range_check;

alter table public.offers
  add constraint offers_discount_percent_range_check
  check (
    discount_type is distinct from 'percent'
    or discount_value is null
    or discount_value <= 100
  );
