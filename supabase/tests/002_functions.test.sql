begin;
select plan(43);

-- Fixtures
select set_config('tests.admin', tests.create_user('admin@functions.test', 'super_admin')::text, true);
select set_config('tests.inactive_admin', tests.create_user('inactive-admin@functions.test', 'super_admin')::text, true);
select set_config('tests.cashier', tests.create_user('cashier@functions.test', 'cashier')::text, true);
select set_config('tests.adjusted', tests.create_user('adjusted@functions.test', 'cashier')::text, true);
select set_config('tests.inactive_cashier', tests.create_user('inactive-cashier@functions.test', 'cashier')::text, true);
select set_config('tests.reader', tests.create_user('reader@functions.test', 'meter_reader')::text, true);
update public.profiles set active = false
where id in (current_setting('tests.inactive_admin')::uuid, current_setting('tests.inactive_cashier')::uuid);

-- Only the cashier has created a password and signed in.
update public.profiles set password_set = true where id = current_setting('tests.cashier')::uuid;
update auth.users set last_sign_in_at = '2026-01-02 03:04:05+00' where id = current_setting('tests.cashier')::uuid;

-- Start without role permissions, so the results do not depend on other local data.
delete from public.role_permissions;

-- Cashiers get tests.view and tests.edit from their role; nobody gets tests.extra by default.
insert into public.permissions (id, code, description, module, module_label)
values (901, 'tests.view', 'Ver pruebas', 'tests', 'Pruebas'),
       (902, 'tests.edit', 'Editar pruebas', 'tests', 'Pruebas'),
       (903, 'tests.extra', 'Extra de pruebas', 'tests', 'Pruebas');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r, public.permissions p
where r.code = 'cashier' and p.code in ('tests.view', 'tests.edit');

-- The adjusted cashier loses tests.view and gains tests.extra.
insert into public.user_permissions (user_id, permission_id, type)
values (current_setting('tests.adjusted')::uuid, 901, 'revoke'),
       (current_setting('tests.adjusted')::uuid, 903, 'grant'),
       (current_setting('tests.inactive_cashier')::uuid, 903, 'grant');

-- is_super_admin()
select tests.as_user(current_setting('tests.admin')::uuid);
select is(public.is_super_admin(), true, 'an active super admin is a super admin');

select tests.as_user(current_setting('tests.inactive_admin')::uuid);
select is(public.is_super_admin(), false, 'an inactive super admin is not');

select tests.as_user(current_setting('tests.cashier')::uuid);
select is(public.is_super_admin(), false, 'a cashier is not');

select tests.as_user(gen_random_uuid());
select is(public.is_super_admin(), false, 'a user without a profile is not');

select tests.as_anon();
select throws_ok('select public.is_super_admin()', '42501', null, 'anon cannot call it');

select tests.as_admin();
select is(public.is_super_admin(), false, 'without a signed-in user the answer is false, not null');

-- has_permission()
select tests.as_user(current_setting('tests.cashier')::uuid);
select is(public.has_permission('tests.view'), true, 'the role gives the permission');
select is(public.has_permission('tests.extra'), false, 'the role does not give this one');
select is(public.has_permission('users.manage'), false, 'a cashier cannot manage users');
select is(public.has_permission('does.not_exist'), false, 'an unknown permission is false');

select tests.as_user(current_setting('tests.adjusted')::uuid);
select is(public.has_permission('tests.view'), false, 'a revoke removes a role permission');
select is(public.has_permission('tests.edit'), true, 'the other role permissions stay');
select is(public.has_permission('tests.extra'), true, 'a grant adds a permission');

select tests.as_user(current_setting('tests.inactive_cashier')::uuid);
select is(
  public.has_permission('tests.edit') or public.has_permission('tests.extra'), false,
  'an inactive user has nothing, neither from the role nor granted'
);

select tests.as_user(current_setting('tests.reader')::uuid);
select is(public.has_permission('tests.view'), false, 'another role does not get the cashier permissions');

select tests.as_user(current_setting('tests.admin')::uuid);
select is(public.has_permission('any.thing'), true, 'an active super admin has every permission');

select tests.as_user(current_setting('tests.inactive_admin')::uuid);
select is(public.has_permission('any.thing'), false, 'an inactive super admin has none');

select tests.as_anon();
select throws_ok($$ select public.has_permission('tests.view') $$, '42501', null, 'anon cannot call has_permission');

-- my_permissions()
select tests.as_user(current_setting('tests.cashier')::uuid);
select is(public.my_permissions(), array['tests.edit', 'tests.view'], 'a cashier gets the role permissions, sorted');

select tests.as_user(current_setting('tests.adjusted')::uuid);
select is(public.my_permissions(), array['tests.edit', 'tests.extra'], 'the adjustments are applied');

select tests.as_user(current_setting('tests.inactive_cashier')::uuid);
select is(public.my_permissions(), array[]::text[], 'an inactive user gets an empty list, not null');

select tests.as_user(current_setting('tests.reader')::uuid);
select is(public.my_permissions(), array[]::text[], 'a role without permissions gets an empty list');

select tests.as_user(current_setting('tests.admin')::uuid);
select ok(
  public.my_permissions() @> array['tests.edit', 'tests.extra', 'tests.view', 'users.manage'],
  'a super admin gets every permission'
);

select tests.as_user(current_setting('tests.inactive_admin')::uuid);
select is(public.my_permissions(), array[]::text[], 'an inactive super admin gets an empty list');

select tests.as_anon();
select throws_ok('select public.my_permissions()', '42501', null, 'anon cannot call my_permissions');

-- list_users()
select tests.as_user(current_setting('tests.admin')::uuid);
select results_eq(
  $$ select email, role_code, active, invitation_pending from public.list_users()
     where email like '%@functions.test' order by email collate "C" $$,
  $$ values ('adjusted@functions.test', 'cashier', true, true),
            ('admin@functions.test', 'super_admin', true, true),
            ('cashier@functions.test', 'cashier', true, false),
            ('inactive-admin@functions.test', 'super_admin', false, true),
            ('inactive-cashier@functions.test', 'cashier', false, true),
            ('reader@functions.test', 'meter_reader', true, true) $$,
  'a super admin sees everyone with role and status'
);
select results_eq(
  $$ select id, full_name, last_sign_in from public.list_users() where email = 'cashier@functions.test' $$,
  $$ values (current_setting('tests.cashier')::uuid, 'cashier', '2026-01-02 03:04:05+00'::timestamptz) $$,
  'it returns the id, the name and the last sign-in'
);

select tests.as_user(current_setting('tests.cashier')::uuid);
select throws_ok('select * from public.list_users()', '42501', null, 'a cashier cannot list users');

select tests.as_user(current_setting('tests.inactive_admin')::uuid);
select throws_ok('select * from public.list_users()', '42501', null, 'an inactive super admin cannot list users');

select tests.as_user(gen_random_uuid());
select throws_ok('select * from public.list_users()', '42501', null, 'a user without a profile cannot list users');

select tests.as_anon();
select throws_ok('select * from public.list_users()', '42501', null, 'anon cannot list users');

-- mark_password_set()
select tests.as_user(current_setting('tests.adjusted')::uuid);
select lives_ok('select public.mark_password_set()', 'a user can mark their own password as set');
select lives_ok('select public.mark_password_set()', 'calling it again is harmless');

select tests.as_user(gen_random_uuid());
select lives_ok('select public.mark_password_set()', 'without a profile it does nothing');

select tests.as_anon();
select throws_ok('select public.mark_password_set()', '42501', null, 'anon cannot call mark_password_set');

select tests.as_user(current_setting('tests.admin')::uuid);
select results_eq(
  $$ select email from public.list_users()
     where email like '%@functions.test' and not invitation_pending order by email collate "C" $$,
  $$ values ('adjusted@functions.test'), ('cashier@functions.test') $$,
  'only the caller stops being pending'
);

-- staff_email_exists(): only the Edge Function (service_role) may call it
select tests.as_admin();
insert into auth.users (id, email) values (gen_random_uuid(), 'no-profile@functions.test');

select set_config('role', 'service_role', true);
select is(public.staff_email_exists('reader@functions.test'), true, 'a pending user counts as existing');
select is(public.staff_email_exists('  READER@Functions.Test '), true, 'case and outer spaces are ignored');
select is(public.staff_email_exists('inactive-cashier@functions.test'), true, 'an inactive user counts as existing');
select is(public.staff_email_exists('no-profile@functions.test'), false, 'an auth user without a profile can be invited again');
select is(public.staff_email_exists('nobody@functions.test'), false, 'an unknown email is false');

select tests.as_user(current_setting('tests.admin')::uuid);
select throws_ok(
  $$ select public.staff_email_exists('reader@functions.test') $$,
  '42501', null, 'signed-in users cannot call it, not even a super admin'
);

select tests.as_anon();
select throws_ok(
  $$ select public.staff_email_exists('reader@functions.test') $$,
  '42501', null, 'anon cannot call staff_email_exists'
);

select tests.as_admin();
select * from finish();
rollback;
