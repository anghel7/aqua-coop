begin;
select plan(42);

-- Fixtures: two super admins (one inactive) and two cashiers with one adjustment each
select set_config('tests.sa', tests.create_user('sa@rls.test', 'super_admin')::text, true);
select set_config('tests.inactive_sa', tests.create_user('inactive-sa@rls.test', 'super_admin')::text, true);
select set_config('tests.c1', tests.create_user('c1@rls.test', 'cashier')::text, true);
select set_config('tests.c2', tests.create_user('c2@rls.test', 'cashier')::text, true);
update public.profiles set active = false where id = current_setting('tests.inactive_sa')::uuid;

insert into public.permissions (id, code, description, module, module_label)
values (901, 'tests.view', 'Ver pruebas', 'tests', 'Pruebas'),
       (902, 'tests.edit', 'Editar pruebas', 'tests', 'Pruebas');
insert into public.user_permissions (user_id, permission_id, type)
values (current_setting('tests.c1')::uuid, 901, 'grant'),
       (current_setting('tests.c2')::uuid, 901, 'grant');

-- A cashier reads only their own rows, plus the catalogs
select tests.as_user(current_setting('tests.c1')::uuid);
select results_eq(
  'select id from public.profiles',
  $$ values (current_setting('tests.c1')::uuid) $$,
  'a cashier sees only their own profile'
);
select results_eq(
  'select user_id from public.user_permissions',
  $$ values (current_setting('tests.c1')::uuid) $$,
  'a cashier sees only their own adjustments'
);
select is((select count(*)::int from public.roles where id in (1, 2, 3)), 3, 'a cashier can read the roles');
select ok(exists (select 1 from public.permissions where id = 901), 'a cashier can read the permissions');
select lives_ok('select 1 from public.role_permissions', 'a cashier can read the role permissions');

-- A cashier changes nothing. RLS filters updates and deletes silently: no error, zero rows.
select lives_ok(
  $$ update public.profiles set full_name = 'hacked' where id = current_setting('tests.c2')::uuid $$,
  'updating someone else gives no error'
);
select lives_ok(
  $$ update public.profiles set role_id = 1, full_name = 'hacked' where id = current_setting('tests.c1')::uuid $$,
  'updating their own role gives no error'
);
select lives_ok(
  $$ update public.user_permissions set type = 'revoke' $$,
  'updating adjustments gives no error'
);
select lives_ok('delete from public.user_permissions', 'deleting adjustments gives no error');
select throws_ok(
  $$ update public.profiles set active = false where id = current_setting('tests.c1')::uuid $$,
  '42501', null, 'active cannot be written by clients'
);
select throws_ok(
  $$ update public.profiles set password_set = true where id = current_setting('tests.c1')::uuid $$,
  '42501', null, 'password_set cannot be written by clients'
);
select throws_ok(
  $$ insert into public.user_permissions values (current_setting('tests.c1')::uuid, 902, 'grant') $$,
  '42501', null, 'a cashier cannot grant themselves a permission'
);
select throws_ok(
  $$ insert into public.profiles (id, full_name, role_id) values (gen_random_uuid(), 'x', 2) $$,
  '42501', null, 'a cashier cannot create profiles'
);
select throws_ok('delete from public.profiles', '42501', null, 'a cashier cannot delete profiles');
select throws_ok(
  $$ insert into public.roles values (99, 'x', 'x') $$,
  '42501', null, 'a cashier cannot create roles'
);

select tests.as_admin();
select results_eq(
  $$ select full_name, role_id::int from public.profiles
     where id in (current_setting('tests.c1')::uuid, current_setting('tests.c2')::uuid) order by full_name $$,
  $$ values ('c1', 2), ('c2', 2) $$,
  'the cashier changed no profile'
);
select is(
  (select count(*)::int from public.user_permissions
   where user_id in (current_setting('tests.c1')::uuid, current_setting('tests.c2')::uuid) and type = 'grant'),
  2, 'the cashier changed no adjustment'
);

-- An inactive super admin is treated like anyone else
select tests.as_user(current_setting('tests.inactive_sa')::uuid);
select results_eq(
  'select id from public.profiles',
  $$ values (current_setting('tests.inactive_sa')::uuid) $$,
  'an inactive super admin sees only their own profile'
);
select throws_ok(
  $$ insert into public.user_permissions values (current_setting('tests.c1')::uuid, 902, 'grant') $$,
  '42501', null, 'an inactive super admin cannot adjust permissions'
);

-- Without signing in there is no access at all
select tests.as_anon();
select throws_ok('select 1 from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select 1 from public.roles', '42501', null, 'anon cannot read roles');

-- An active super admin sees and manages everyone
select tests.as_user(current_setting('tests.sa')::uuid);
select is(
  (select count(*)::int from public.profiles where id in (
    current_setting('tests.sa')::uuid, current_setting('tests.inactive_sa')::uuid,
    current_setting('tests.c1')::uuid, current_setting('tests.c2')::uuid)),
  4, 'a super admin sees every profile'
);
select is(
  (select count(*)::int from public.user_permissions
   where user_id in (current_setting('tests.c1')::uuid, current_setting('tests.c2')::uuid)),
  2, 'a super admin sees every adjustment'
);
select lives_ok(
  $$ update public.profiles set full_name = 'Renamed', role_id = 3 where id = current_setting('tests.c2')::uuid $$,
  'a super admin can edit a profile'
);
select results_eq(
  $$ select full_name, role_id::int from public.profiles where id = current_setting('tests.c2')::uuid $$,
  $$ values ('Renamed', 3) $$,
  'the edit is saved'
);
select throws_ok(
  $$ update public.profiles set active = false where id = current_setting('tests.c2')::uuid $$,
  '42501', null, 'not even a super admin writes active from the client'
);
select lives_ok(
  $$ insert into public.user_permissions values (current_setting('tests.c1')::uuid, 902, 'grant') $$,
  'a super admin can add an adjustment'
);
update public.user_permissions set type = 'revoke'
where user_id = current_setting('tests.c1')::uuid and permission_id = 902;
delete from public.user_permissions
where user_id = current_setting('tests.c1')::uuid and permission_id = 901;
select results_eq(
  $$ select permission_id::int, type from public.user_permissions where user_id = current_setting('tests.c1')::uuid $$,
  $$ values (902, 'revoke') $$,
  'a super admin can change and delete adjustments'
);
select throws_ok(
  $$ insert into public.roles values (99, 'x', 'x') $$,
  '42501', null, 'the catalogs change only through migrations'
);

-- Safeguards that apply even to an active super admin
select throws_ok(
  $$ update public.profiles set role_id = 2 where id = current_setting('tests.sa')::uuid $$,
  'cannot_change_own_role_or_status', 'a super admin cannot change their own role'
);
select lives_ok(
  $$ update public.profiles set full_name = 'Owner' where id = current_setting('tests.sa')::uuid $$,
  'a super admin can change their own name'
);
select throws_ok(
  $$ update public.profiles set role_id = 1 where id = current_setting('tests.c1')::uuid $$,
  'super_admin_not_assignable', 'the super admin role cannot be given from the app'
);
select lives_ok(
  $$ update public.profiles set full_name = 'Other' where id = current_setting('tests.inactive_sa')::uuid $$,
  'renaming someone who is already a super admin is allowed'
);
select throws_ok(
  $$ insert into public.user_permissions values (current_setting('tests.inactive_sa')::uuid, 902, 'grant') $$,
  'super_admin_has_no_adjustments', 'a super admin cannot receive adjustments'
);
select throws_ok(
  $$ update public.user_permissions set user_id = current_setting('tests.inactive_sa')::uuid
     where user_id = current_setting('tests.c1')::uuid $$,
  'super_admin_has_no_adjustments', 'an adjustment cannot be moved to a super admin'
);

-- With SQL (no signed-in user) the role can be given, and it clears the adjustments
select tests.as_admin();
select lives_ok(
  $$ update public.profiles set role_id = 1 where id = current_setting('tests.c1')::uuid $$,
  'the super admin role can be given with SQL'
);
select is_empty(
  $$ select 1 from public.user_permissions where user_id = current_setting('tests.c1')::uuid $$,
  'becoming a super admin clears the adjustments'
);

-- There is always an active super admin. Leave only sa and c1, whatever else the database holds.
update public.profiles set active = false
where role_id = 1 and id not in (current_setting('tests.sa')::uuid, current_setting('tests.c1')::uuid);
select throws_ok(
  'update public.profiles set active = false where role_id = 1',
  'last_super_admin_required', 'deactivating all of them at once is rejected'
);
select lives_ok(
  $$ update public.profiles set role_id = 2 where id = current_setting('tests.c1')::uuid $$,
  'a super admin can be demoted while another one is active'
);
select throws_ok(
  $$ update public.profiles set active = false where id = current_setting('tests.sa')::uuid $$,
  'last_super_admin_required', 'the last active super admin cannot be deactivated'
);
select throws_ok(
  $$ update public.profiles set role_id = 2 where id = current_setting('tests.sa')::uuid $$,
  'last_super_admin_required', 'the last active super admin cannot be demoted'
);
select throws_ok(
  $$ delete from auth.users where id = current_setting('tests.sa')::uuid $$,
  'last_super_admin_required', 'the last active super admin cannot be deleted'
);

select * from finish();
rollback;
