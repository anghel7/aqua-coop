-- Who can read and change each row. The table privileges (grants) live in the first migration.
-- Functions are wrapped in (select ...) so Postgres runs them once per query, not once per row.

-- Catalogs: any signed-in user reads them; they change only through migrations.
create policy "Signed-in users read roles"
on public.roles for select to authenticated
using (true);

create policy "Signed-in users read permissions"
on public.permissions for select to authenticated
using (true);

create policy "Signed-in users read role permissions"
on public.role_permissions for select to authenticated
using (true);

-- Profiles: creating, activating and deactivating are done by the admin-users Edge Function.
create policy "Users read their own profile, super admins read all"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_super_admin()));

create policy "Super admins update profiles"
on public.profiles for update to authenticated
using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

-- Per-user adjustments
create policy "Users read their own adjustments, super admins read all"
on public.user_permissions for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_super_admin()));

create policy "Super admins insert adjustments"
on public.user_permissions for insert to authenticated
with check ((select public.is_super_admin()));

create policy "Super admins update adjustments"
on public.user_permissions for update to authenticated
using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

create policy "Super admins delete adjustments"
on public.user_permissions for delete to authenticated
using ((select public.is_super_admin()));

-- Safeguards. Error messages are stable codes that the frontend translates.
-- auth.uid() is null for the Edge Function and for SQL run in the dashboard.

-- Nobody changes their own role or status.
create function public.protect_own_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() = old.id
    and (new.role_id is distinct from old.role_id or new.active is distinct from old.active)
  then
    raise exception 'cannot_change_own_role_or_status';
  end if;
  return new;
end;
$$;

create trigger protect_own_fields
before update on public.profiles
for each row execute function public.protect_own_fields();

-- The super admin role belongs to the system owner: it is given only with SQL, never from the app.
create function public.reject_super_admin_promotion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
    and (tg_op = 'INSERT' or new.role_id is distinct from old.role_id)
    and exists (select 1 from public.roles r where r.id = new.role_id and r.code = 'super_admin')
  then
    raise exception 'super_admin_not_assignable';
  end if;
  return new;
end;
$$;

create trigger reject_super_admin_promotion
before insert or update on public.profiles
for each row execute function public.reject_super_admin_promotion();

-- There is always an active super admin. It runs after the change, so it also covers statements that
-- touch several rows. The lock makes simultaneous changes wait for each other.
create function public.protect_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not old.active
    or not exists (select 1 from public.roles r where r.id = old.role_id and r.code = 'super_admin')
  then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.protect_last_super_admin'));

  if not exists (
    select 1
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.active and r.code = 'super_admin'
  ) then
    raise exception 'last_super_admin_required';
  end if;
  return null;
end;
$$;

create trigger protect_last_super_admin
after update of role_id, active or delete on public.profiles
for each row execute function public.protect_last_super_admin();

-- A super admin already has every permission, so adjustments make no sense.
create function public.reject_super_admin_adjustments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = new.user_id and r.code = 'super_admin'
  ) then
    raise exception 'super_admin_has_no_adjustments';
  end if;
  return new;
end;
$$;

create trigger reject_super_admin_adjustments
before insert or update on public.user_permissions
for each row execute function public.reject_super_admin_adjustments();

create function public.clear_adjustments_on_promotion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.roles r where r.id = new.role_id and r.code = 'super_admin') then
    delete from public.user_permissions up where up.user_id = new.id;
  end if;
  return null;
end;
$$;

create trigger clear_adjustments_on_promotion
after update of role_id on public.profiles
for each row
when (new.role_id is distinct from old.role_id)
execute function public.clear_adjustments_on_promotion();

revoke execute on function
  public.protect_own_fields(),
  public.reject_super_admin_promotion(),
  public.protect_last_super_admin(),
  public.reject_super_admin_adjustments(),
  public.clear_adjustments_on_promotion()
from public, anon, authenticated;
