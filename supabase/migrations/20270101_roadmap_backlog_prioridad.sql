-- Roadmap de Producto: agrega prioridad (alta, media, baja), habilita el estado 'backlog',
-- actualiza los módulos permitidos (CxC, Recibos, Retenciones, Roadmap de Producto)
-- y restringe la revisión/aprobación/cambio de estado exclusivamente a ftapia@multiconsultores.com.

alter table public.ideas
  add column if not exists priority varchar(10) not null default 'media';

alter table public.ideas
  drop constraint if exists ideas_priority_check;

alter table public.ideas
  add constraint ideas_priority_check
  check (priority in ('alta', 'media', 'baja'));

-- Actualiza los módulos permitidos para incluir los nuevos módulos de OneOS.
alter table public.ideas
  drop constraint if exists ideas_module_check;

alter table public.ideas
  add constraint ideas_module_check
  check (
    module in (
      'dashboard', 'clientes', 'contactos', 'prospectos', 'ofertas',
      'operaciones', 'certificados', 'facturacion', 'cuentas_por_cobrar',
      'recibos', 'retenciones', 'improve', 'ideas', 'administracion', 'general'
    )
  );

-- Elimina cualquier check constraint previa que mencione roadmap_status o ideas_roadmap_coherente.
do $$
declare
  r record;
begin
  for r in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'ideas'
      and con.contype = 'c'
      and (
        con.conname = 'ideas_roadmap_coherente'
        or pg_get_constraintdef(con.oid) ilike '%roadmap_status%'
      )
  loop
    execute format('alter table public.ideas drop constraint if exists %I', r.conname);
  end loop;
end $$;

alter table public.ideas
  add constraint ideas_roadmap_coherente
  check (
    (status = 'aprobada' and roadmap_status in ('planificada', 'en_desarrollo', 'backlog', 'hecha', 'por_iniciar', 'en_progreso', 'implementada'))
    or (status in ('borrador', 'rechazada') and roadmap_status is null)
  );

-- Política exclusiva para ftapia@multiconsultores.com en updates.
drop policy if exists ideas_owner_manage on public.ideas;
create policy ideas_owner_manage
  on public.ideas
  for update
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ftapia@multiconsultores.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ftapia@multiconsultores.com');
