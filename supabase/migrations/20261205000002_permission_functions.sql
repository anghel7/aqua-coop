-- Answers "who is calling and what may they do?". Used by the app and by the RLS policies.
-- Security definer: the functions read tables that RLS hides from the caller.

-- True when the caller is an active super admin.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = auth.uid()
      and p.active
      and r.code = 'super_admin'
  );
$$;

revoke execute on function public.is_super_admin() from public, anon, service_role;
grant execute on function public.is_super_admin() to authenticated;

-- True when the caller has the permission: (role permissions + grants) - revokes.
-- An active super admin has every permission; an inactive user has none.
create or replace function public.has_permission(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.profiles p
    join public.permissions perm on perm.code = p_code
    left join public.role_permissions rp on rp.role_id = p.role_id and rp.permission_id = perm.id
    left join public.user_permissions up on up.user_id = p.id and up.permission_id = perm.id
    where p.id = auth.uid()
      and p.active
      and (
        up.type = 'grant'
        or (up.type is null and rp.permission_id is not null) -- no adjustment: the role decides
      )
  );
$$;

revoke execute on function public.has_permission(text) from public, anon, service_role;
grant execute on function public.has_permission(text) to authenticated;

-- Codes of every permission the caller has, sorted. Empty (not null) when there are none.
create or replace function public.my_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.code order by p.code collate "C"), '{}')
  from public.permissions p
  where public.has_permission(p.code);
$$;

revoke execute on function public.my_permissions() from public, anon, service_role;
grant execute on function public.my_permissions() to authenticated;

-- Staff list for the users screen. Super admins only: anyone else gets error 42501.
create or replace function public.list_users()
returns table (
  id                 uuid,
  full_name          text,
  email              text,
  role_code          text,
  active             boolean,
  invitation_pending boolean,
  last_sign_in       timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select p.id, p.full_name, u.email::text, r.code, p.active, not p.password_set, u.last_sign_in_at
  from public.profiles p
  join public.roles r on r.id = p.role_id
  join auth.users u on u.id = p.id
  order by p.full_name, p.id;
end;
$$;

revoke execute on function public.list_users() from public, anon, service_role;
grant execute on function public.list_users() to authenticated;

-- Records that the caller has created a password, so the invitation is no longer pending.
-- Needed because Supabase does not tell an invitation session from a normal one.
create or replace function public.mark_password_set()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.profiles
  set password_set = true
  where id = auth.uid()
    and not password_set;
$$;

revoke execute on function public.mark_password_set() from public, anon, service_role;
grant execute on function public.mark_password_set() to authenticated;

-- True when the email already belongs to someone with a profile. The admin-users Edge Function calls
-- it before inviting, because Supabase does not fail when inviting a pending user again.
-- An auth user without a profile is a half-finished invitation: it returns false so it can be repeated.
create or replace function public.staff_email_exists(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.profiles p on p.id = u.id
    where lower(u.email) = lower(btrim(p_email))
  );
$$;

revoke execute on function public.staff_email_exists(text) from public, anon, authenticated;
grant execute on function public.staff_email_exists(text) to service_role;
