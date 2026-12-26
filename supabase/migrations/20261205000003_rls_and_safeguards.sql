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
