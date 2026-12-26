begin;
select plan(6);

-- Fixtures
select set_config('tests.admin', tests.create_user('admin@functions.test', 'super_admin')::text, true);
select set_config('tests.inactive_admin', tests.create_user('inactive-admin@functions.test', 'super_admin')::text, true);
select set_config('tests.cashier', tests.create_user('cashier@functions.test', 'cashier')::text, true);
update public.profiles set active = false where id = current_setting('tests.inactive_admin')::uuid;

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

select * from finish();
rollback;
