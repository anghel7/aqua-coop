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
