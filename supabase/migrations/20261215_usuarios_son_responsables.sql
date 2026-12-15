-- Los responsables de ofertas y proyectos pasan a ser los usuarios (user_roles).
-- Los usuarios se crean en Supabase Auth; esta migración les crea su fila automáticamente.
-- (Ya aplicada en el proyecto como «usuarios_son_responsables».)

-- 1. Nombre para mostrar (es lo que se guarda en offers.owner, service_orders.assignee y prospects.owner)
alter table public.user_roles add column if not exists full_name varchar(60);
alter table public.user_roles drop constraint if exists user_roles_full_name_check;
alter table public.user_roles add constraint user_roles_full_name_check
  check (full_name is null or length(btrim(full_name)) > 0);
create unique index if not exists user_roles_full_name_unique
  on public.user_roles (lower(btrim(full_name))) where full_name is not null;
comment on column public.user_roles.full_name is
  'Nombre con que aparece el usuario como responsable en ofertas, proyectos y prospectos. Los registros guardan este nombre como texto.';

-- 2. Todo usuario de Auth debe tener fila; completar correos faltantes
insert into public.user_roles (user_id, email, role, active)
select u.id, u.email, 'user', true
from auth.users u
where not exists (select 1 from public.user_roles r where r.user_id = u.id);

update public.user_roles r set email = u.email
from auth.users u
where u.id = r.user_id and r.email is null;

-- 3. Al crear un usuario en Supabase se crea su fila. El rol NUNCA se toma de los metadatos.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into public.user_roles (user_id, email, role, active, full_name)
    values (new.id, new.email, 'user', true, nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''))
    on conflict (user_id) do nothing;
  exception when unique_violation then
    insert into public.user_roles (user_id, email, role, active)
    values (new.id, new.email, 'user', true)
    on conflict (user_id) do nothing;
  end;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Un administrador desactivado deja de ser administrador
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin' and active
  );
$$;

-- 5. Permisos: todos los usuarios con sesión ven la lista (para elegir responsables);
--    solo administradores cambian nombre, rol y estado. No se crean ni borran filas desde la app.
drop policy if exists ver_mi_rol on public.user_roles;
drop policy if exists ver_equipo on public.user_roles;
create policy ver_equipo on public.user_roles
  for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists admin_actualiza_usuarios on public.user_roles;
create policy admin_actualiza_usuarios on public.user_roles
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.user_roles from anon;
revoke insert, delete, update on public.user_roles from authenticated;
grant select on public.user_roles to authenticated;
grant update (role, active, full_name) on public.user_roles to authenticated;

-- 6. Un administrador no puede quitarse a sí mismo el acceso desde la app
create or replace function public.user_roles_proteger_propio()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.user_id = (select auth.uid()) and old.role = 'admin'
     and (new.role <> 'admin' or new.active = false) then
    raise exception 'No puedes quitarte a ti mismo el rol de administrador ni desactivarte.';
  end if;
  return new;
end;
$$;

drop trigger if exists user_roles_proteger_propio on public.user_roles;
create trigger user_roles_proteger_propio
  before update on public.user_roles
  for each row execute function public.user_roles_proteger_propio();
