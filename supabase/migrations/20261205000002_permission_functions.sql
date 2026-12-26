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
