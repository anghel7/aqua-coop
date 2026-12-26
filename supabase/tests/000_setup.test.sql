-- Installs the helpers shared by the other test files. It runs first (alphabetical order) and is
-- the only test file that persists changes. Local database only.

create extension if not exists pgtap with schema extensions;

create schema if not exists tests;

-- Creates an auth user with its profile and returns its id.
create or replace function tests.create_user(p_email text, p_role text)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at)
  values (
    v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    p_email, now(), now(), now()
  );

  insert into public.profiles (id, full_name, role_id)
  select v_id, split_part(p_email, '@', 1), r.id
  from public.roles r
  where r.code = p_role;

  if not found then
    raise exception 'unknown role: %', p_role;
  end if;

  return v_id;
end;
$$;

-- The next three switch the caller until the end of the transaction or the next switch.
create or replace function tests.as_user(p_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function tests.as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end;
$$;

create or replace function tests.as_admin()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'postgres', true);
end;
$$;

-- The helpers must stay callable after switching roles.
grant usage on schema tests to anon, authenticated, service_role;
grant execute on all functions in schema tests to anon, authenticated, service_role;

begin;
select plan(1);
select ok(true, 'helpers installed');
select * from finish();
rollback;
