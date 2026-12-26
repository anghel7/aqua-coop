begin;
select plan(27);

-- Structure
select has_table('public', 'roles', 'roles exists');
select has_table('public', 'permissions', 'permissions exists');
select has_table('public', 'role_permissions', 'role_permissions exists');
select has_table('public', 'profiles', 'profiles exists');
select has_table('public', 'user_permissions', 'user_permissions exists');

select col_is_pk('public', 'role_permissions', array['role_id', 'permission_id'], 'role_permissions has a composite key');
select col_is_pk('public', 'user_permissions', array['user_id', 'permission_id'], 'user_permissions has a composite key');

select is_empty(
  $$ select table_name, column_name from information_schema.columns
     where table_schema = 'public'
       and table_name in ('roles', 'permissions', 'role_permissions', 'profiles', 'user_permissions')
       and is_nullable = 'YES' $$,
  'every column is required'
);

select set_eq(
  $$ select relname::text from pg_class
     where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity
       and relname in ('roles', 'permissions', 'role_permissions', 'profiles', 'user_permissions') $$,
  array['permissions', 'profiles', 'role_permissions', 'roles', 'user_permissions'],
  'RLS is enabled on the five tables'
);

-- Initial data
select results_eq(
  'select code from public.roles order by id',
  array['super_admin', 'cashier', 'meter_reader'],
  'the three roles exist in order'
);
select results_eq(
  $$ select assignable from public.permissions where code = 'users.manage' $$,
  array[false],
  'users.manage exists and is not assignable'
);

-- Fixtures
insert into public.permissions (id, code, description, module, module_label)
values (901, 'tests.view', 'Ver pruebas', 'tests', 'Pruebas'),
       (902, 'tests.edit', 'Editar pruebas', 'tests', 'Pruebas');
insert into public.role_permissions (role_id, permission_id) values (2, 902);
select set_config('tests.user_id', tests.create_user('schema@example.com', 'cashier')::text, true);

-- Rules
select lives_ok(
  $$ insert into public.user_permissions values (current_setting('tests.user_id')::uuid, 901, 'grant') $$,
  'an assignable permission can be adjusted'
);
select throws_ok(
  $$ insert into public.user_permissions values (current_setting('tests.user_id')::uuid, 902, 'other') $$,
  '23514', null, 'type only accepts grant or revoke'
);
select throws_ok(
  $$ insert into public.user_permissions values (current_setting('tests.user_id')::uuid, 1, 'grant') $$,
  'permission_not_assignable', 'users.manage cannot be adjusted on insert'
);
select throws_ok(
  $$ update public.user_permissions set permission_id = 1 where user_id = current_setting('tests.user_id')::uuid $$,
  'permission_not_assignable', 'users.manage cannot be adjusted on update'
);
select throws_ok(
  $$ update public.profiles set full_name = '   ' where id = current_setting('tests.user_id')::uuid $$,
  '23514', null, 'full_name cannot be blank'
);
select throws_ok(
  'delete from public.roles where id = 2',
  '23503', null, 'a role in use cannot be deleted'
);
select throws_ok(
  'delete from public.permissions where id = 901',
  '23503', null, 'a permission adjusted for a user cannot be deleted'
);
select throws_ok(
  'delete from public.permissions where id = 902',
  '23503', null, 'a permission included in a role cannot be deleted'
);

-- now() is fixed inside a transaction, so start from an old date.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'old@example.com');
insert into public.profiles (id, full_name, role_id, updated_at)
values ('00000000-0000-0000-0000-0000000000a1', 'Old', 2, '2020-01-01');
update public.profiles set full_name = 'New' where id = '00000000-0000-0000-0000-0000000000a1';
select results_eq(
  $$ select updated_at from public.profiles where id = '00000000-0000-0000-0000-0000000000a1' $$,
  'select now()',
  'editing a profile refreshes updated_at'
);

-- Table privileges
select is_empty(
  $$ select t from unnest(array['roles', 'permissions', 'role_permissions', 'profiles', 'user_permissions']) t
     where has_any_column_privilege('anon', 'public.' || t, 'select, insert, update')
        or has_table_privilege('anon', 'public.' || t, 'delete, truncate') $$,
  'anon has no access'
);
select ok(
  has_column_privilege('authenticated', 'public.profiles', 'full_name', 'update')
  and has_column_privilege('authenticated', 'public.profiles', 'role_id', 'update'),
  'authenticated may update full_name and role_id'
);
select ok(
  not has_column_privilege('authenticated', 'public.profiles', 'active', 'update')
  and not has_column_privilege('authenticated', 'public.profiles', 'password_set', 'update'),
  'authenticated may not update active or password_set'
);
select ok(
  not has_any_column_privilege('authenticated', 'public.profiles', 'insert')
  and not has_table_privilege('authenticated', 'public.profiles', 'delete'),
  'authenticated may not create or delete profiles'
);
select is_empty(
  $$ select t from unnest(array['roles', 'permissions', 'role_permissions']) t
     where has_any_column_privilege('authenticated', 'public.' || t, 'insert, update')
        or has_table_privilege('authenticated', 'public.' || t, 'delete, truncate') $$,
  'authenticated may only read the catalogs'
);

-- Deleting the auth user removes everything that hangs from it
delete from auth.users where id = current_setting('tests.user_id')::uuid;
select is_empty(
  $$ select 1 from public.profiles where id = current_setting('tests.user_id')::uuid $$,
  'deleting the auth user deletes the profile'
);
select is_empty(
  $$ select 1 from public.user_permissions where user_id = current_setting('tests.user_id')::uuid $$,
  'deleting the auth user deletes the adjustments'
);

select * from finish();
rollback;
