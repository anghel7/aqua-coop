-- Roles, permissions and staff profiles.
-- Effective permissions = (role permissions + 'grant' adjustments) - 'revoke' adjustments.

create table public.roles (
  id   smallint primary key,
  code text not null unique,
  name text not null
);

create table public.permissions (
  id           smallint primary key,
  code         text not null unique, -- 'module.action'
  description  text not null,
  module       text not null,
  module_label text not null,
  assignable   boolean not null default true -- false: cannot be adjusted per user
);

create table public.role_permissions (
  role_id       smallint not null references public.roles (id),
  permission_id smallint not null references public.permissions (id),
  primary key (role_id, permission_id)
);

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null check (btrim(full_name) <> ''),
  role_id      smallint not null references public.roles (id),
  active       boolean not null default true,
  password_set boolean not null default false, -- true once the person has created a password
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.user_permissions (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  permission_id smallint not null references public.permissions (id),
  type          text not null check (type in ('grant', 'revoke')),
  primary key (user_id, permission_id)
);

-- Triggers

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- Security definer: the check must see the permission even if RLS hides it from the caller.
create function public.check_permission_assignable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.permissions p
    where p.id = new.permission_id and not p.assignable
  ) then
    raise exception 'permission_not_assignable';
  end if;
  return new;
end;
$$;

create trigger check_permission_assignable
before insert or update on public.user_permissions
for each row execute function public.check_permission_assignable();

revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.check_permission_assignable() from public, anon, authenticated;

-- Security: without policies, RLS lets clients read nothing. The policies come in a later migration.

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_permissions enable row level security;

revoke all on public.roles, public.permissions, public.role_permissions, public.profiles, public.user_permissions
  from public, anon, authenticated;

grant all on public.roles, public.permissions, public.role_permissions, public.profiles, public.user_permissions
  to service_role;

grant select on public.roles, public.permissions, public.role_permissions, public.profiles, public.user_permissions
  to authenticated;
-- active and password_set are left out on purpose: clients cannot write them.
grant update (full_name, role_id) on public.profiles to authenticated;
grant insert, update, delete on public.user_permissions to authenticated;

-- Initial data. It lives here because `supabase db push` does not apply seed.sql by default.

insert into public.roles (id, code, name) values
  (1, 'super_admin', 'Super administrador'),
  (2, 'cashier', 'Administrador (Cajero)'),
  (3, 'meter_reader', 'Lector de medidores');

insert into public.permissions (id, code, description, module, module_label, assignable) values
  (1, 'users.manage', 'Gestionar usuarios', 'users', 'Usuarios', false);
