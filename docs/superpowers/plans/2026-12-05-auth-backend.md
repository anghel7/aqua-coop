# Autenticación (backend: Supabase) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Base de datos, seguridad y operaciones de usuarios en Supabase: roles con permisos ajustables por usuario, protección con RLS e invitación del personal por correo.

**Architecture:** Supabase (Postgres + Auth + Edge Functions) es la fuente de verdad: tablas de roles/permisos/ajustes, función `has_permission()` usada por RLS, y una Edge Function para operaciones de Auth admin.

**Tech Stack:** Supabase CLI + Docker (stack local), Postgres, pgTAP (`supabase test db`), Deno (vía paquete npm `deno`) para Edge Functions.

**Spec:** `docs/superpowers/specs/2026-12-05-auth-design.md`

**Plan relacionado:** `docs/superpowers/plans/2026-12-05-auth-frontend.md`. Este plan va primero y no depende del frontend.

## Global Constraints

- **Idioma:** archivos, carpetas, tablas, columnas, funciones, triggers, códigos, tipos, pruebas y commits en inglés. En español solo lo que ve el usuario: correos, `message` de la Edge Function, y los valores `roles.name`, `permissions.description` y `permissions.module_label`.
- La clave secreta / `service_role` **solo** existe en Edge Functions (variable de entorno del runtime). Nunca en `src/`.
- RLS activado en todas las tablas de `public`, con `grant` explícitos. Funciones `SECURITY DEFINER` con `set search_path = ''`, nombres calificados y `revoke execute ... from public, anon`.
- Roles: 1 `super_admin` (`Super administrador`), 2 `cashier` (`Administrador (Cajero)`), 3 `meter_reader` (`Lector de medidores`).
- Formato de permisos: `module.action`. Catálogo inicial: `users.manage` (`assignable = false`). `cashier` y `meter_reader` empiezan sin permisos; cada módulo futuro agrega los suyos por migración.
- Los errores lanzados por triggers usan un código estable en inglés como mensaje (tabla del contrato); el frontend los traduce.
- Contraseña mínima: 8 caracteres.
- Los usuarios no se borran: se desactivan (`profiles.active = false` + ban en Auth).
- Commits en inglés con prefijo convencional, más la línea de coautoría que corresponda a quien implemente.

## Contrato con el frontend

Si cambia un nombre, parámetro o respuesta, actualizar también el plan de frontend.

| Pieza | Definida en |
|---|---|
| Tablas `roles`, `permissions`, `role_permissions`, `profiles`, `user_permissions` | Task 1 |
| `my_permissions()`, `list_users()`, `mark_password_set()` | Task 2 |
| Políticas RLS y errores de triggers | Task 3 |
| Edge Function `admin-users` | Task 4 |
| Enlaces de correo hacia `<url de la app>/nueva-contrasena` | Task 1 y 4 |

**Cómo se ve un rechazo:** un `insert` no permitido falla con `42501`. Un `update` o `delete` filtrado por RLS **no da error: afecta 0 filas**. El frontend debe comprobar las filas devueltas.

| Error de trigger | Significado |
|---|---|
| `permission_not_assignable` | El permiso no se puede ajustar por usuario |
| `cannot_change_own_role_or_status` | Nadie cambia su propio rol o estado |
| `last_super_admin_required` | Debe quedar un super administrador activo |
| `super_admin_has_no_adjustments` | Un super administrador no admite ajustes |

## Review Focus

1. **Escalada de privilegios** → un cajero no puede cambiar su rol, sus permisos ni los de otros. (Task 3)
2. **Permiso revocado o usuario desactivado** → `has_permission()` devuelve `false` de inmediato. (Task 2)
3. **Invitado que no creó su contraseña** → sigue como invitación pendiente aunque haya abierto el enlace, y se le puede enviar otro. (Task 2 y 4)
4. **Invitar un correo ya registrado** → 409 con `Ya existe un usuario con ese correo`. (Task 4)
5. **Último super administrador** → nunca queda el sistema sin uno activo. (Task 3 y 4)
6. **Producción sin datos iniciales** → roles y permisos llegan con `db push`, porque están en una migración. (Task 1)

---

## Estructura de archivos

```
supabase/
  config.toml                                   # Task 1, Task 4
  migrations/
    20261205000001_auth_schema.sql              # tablas, grants, roles y permisos iniciales (Task 1)
    20261205000002_permission_functions.sql     # Task 2
    20261205000003_rls_and_safeguards.sql       # Task 3
  tests/
    000_setup.test.sql                          # instala los helpers (Task 1)
    001_schema.test.sql                         # Task 1
    002_functions.test.sql                      # Task 2
    003_rls.test.sql                            # Task 3
  templates/
    invitation.html, recovery.html              # contenido en español (Task 4)
  functions/admin-users/
    index.ts                                    # Deno.serve → handle() (Task 4)
    handler.ts                                  # lógica pura con dependencias inyectadas (Task 4)
    handler.test.ts                             # Task 4
README.md                                       # secciones de backend (Task 5)
```

No hay `seed.sql`: `supabase db push` no lo aplica por defecto, así que los datos iniciales van en la migración.

---

### Task 1: Stack local de Supabase y esquema base

**Files:**
- Create: `supabase/config.toml` (vía `npx supabase init`), `supabase/migrations/20261205000001_auth_schema.sql`, `supabase/tests/000_setup.test.sql`, `supabase/tests/001_schema.test.sql`
- Modify: `package.json` (devDependency `supabase`; scripts `db:start`, `db:reset`, `db:test`)

**Interfaces:**
- Produces (tablas en `public`):
  - `roles(id smallint, code text unique, name text)`
  - `permissions(id smallint, code text unique, description text, module text, module_label text, assignable boolean default true)`
  - `role_permissions(role_id, permission_id)`, PK compuesta
  - `profiles(id uuid → auth.users on delete cascade, full_name text, role_id smallint, active boolean default true, password_set boolean default false, created_at timestamptz, updated_at timestamptz)`
  - `user_permissions(user_id uuid, permission_id smallint, type text check (type in ('grant','revoke')))`, PK `(user_id, permission_id)`
- Produces (datos en la migración): los tres roles y el permiso 1 `users.manage` (`module = 'users'`, `module_label = 'Usuarios'`, `description = 'Gestionar usuarios'`, `assignable = false`).
- Produces (helpers, esquema `tests`): `tests.create_user(p_email text, p_role text) returns uuid` (inserta en `auth.users` y `profiles`), `tests.as_user(p_id uuid)` (rol `authenticated` y `request.jwt.claims` con `sub`), `tests.as_anon()`, `tests.as_admin()` (vuelve a `postgres`, sin claims). Los helpers deben poder ejecutarse también después de cambiar de rol.

- [ ] **Step 1:** `npm i -D supabase`, `npx supabase init`. En `config.toml`: `[auth] minimum_password_length = 8`, `enable_signup = false`, `site_url = "http://localhost:4200"`, `additional_redirect_urls = ["http://localhost:4200/nueva-contrasena"]`; `[db.seed] enabled = false`. No desactivar `[auth.email] enable_signup`, porque deshabilita el ingreso por correo. Scripts: `"db:start": "supabase start"`, `"db:reset": "supabase db reset"`, `"db:test": "supabase test db"`. Ejecutar `npm run db:start` → Expected: muestra API URL, publishable key y URL de la bandeja de correo local.
- [ ] **Step 2:** `000_setup.test.sql`: crea la extensión `pgtap` y el esquema `tests` con sus helpers **fuera** de la transacción, y termina con una prueba mínima (`begin; select plan(1); select ok(true, 'helpers installed'); select * from finish(); rollback;`). Es el único archivo que persiste cambios, y solo en la base local; se ejecuta primero por orden alfabético.
- [ ] **Step 3: Test que falla** — `001_schema.test.sql` (`begin; select plan(n); ... select * from finish(); rollback;`, igual que los siguientes):
  - `has_table` para las 5 tablas; `col_is_pk('public','user_permissions', array['user_id','permission_id'])`.
  - Códigos de `roles` ordenados por id = `super_admin`, `cashier`, `meter_reader`; existe `users.manage` con `assignable = false`.
  - Insertar `user_permissions` con `type = 'other'` → `23514`.
  - Insertar `user_permissions` con `users.manage` → `permission_not_assignable`.
  - Las 5 tablas tienen `relrowsecurity = true`.
- [ ] **Step 4:** `npm run db:test` → Expected: FAIL (tablas inexistentes).
- [ ] **Step 5:** Escribir la migración: tablas, trigger `check_permission_assignable` (before insert/update en `user_permissions`), trigger que mantiene `updated_at`, RLS en todas, datos iniciales y permisos de tabla:
  - revocar todo a `anon` y `authenticated` en las 5 tablas; dar todo a `service_role`;
  - a `authenticated`: `select` en las 5; `update (full_name, role_id)` en `profiles`; `insert, update, delete` en `user_permissions`. Así `active` y `password_set` no se pueden escribir desde el cliente.
- [ ] **Step 6:** `npm run db:reset && npm run db:test` → Expected: PASS.
- [ ] **Step 7:** Commit `feat(db): add roles, permissions and profiles schema`.

---

### Task 2: Funciones de permisos

**Files:**
- Create: `supabase/migrations/20261205000002_permission_functions.sql`, `supabase/tests/002_functions.test.sql`

**Interfaces:**
- Consumes: tablas y helpers de Task 1.
- Produces (todas `security definer`, `set search_path = ''`, ejecutables solo por `authenticated`; las de lectura, `stable`):
  - `public.is_super_admin() returns boolean` — `auth.uid()` tiene rol `super_admin` y está activo.
  - `public.has_permission(p_code text) returns boolean` — `true` si es super admin activo; si no, `(rol ∪ grant) − revoke`; `false` si está inactivo o sin perfil.
  - `public.my_permissions() returns text[]` — permisos efectivos del llamador, ordenados (super admin: todos los códigos).
  - `public.list_users() returns table(id uuid, full_name text, email text, role_code text, active boolean, invitation_pending boolean, last_sign_in timestamptz)` — lanza `42501` si no es super admin; `invitation_pending = not password_set`.
  - `public.mark_password_set() returns void` — pone `password_set = true` solo en el perfil del llamador. Se necesita porque Supabase no distingue una sesión abierta con la invitación de una normal.

- [ ] **Step 1: Test que falla** — `002_functions.test.sql`. Insertar los permisos de prueba `tests.view`, `tests.edit` y `tests.extra`, y asignar los dos primeros a `cashier`:
  - cajero sin ajustes: `has_permission('tests.view')` = true; `has_permission('users.manage')` = false.
  - con `revoke` de `tests.view`: false; `my_permissions()` = `{tests.edit}`.
  - con `grant` de `tests.extra`: true.
  - cajero inactivo: `has_permission('tests.edit')` = false y `my_permissions()` = `{}`.
  - `meter_reader` sin ajustes: `my_permissions()` = `{}`.
  - super admin: `has_permission('any.thing')` = true; `my_permissions()` contiene `users.manage`.
  - anónimo: ejecutar `has_permission` → `42501`.
  - `list_users()` como cajero → `42501`; como super admin devuelve los usuarios creados por la prueba.
  - `mark_password_set()` como cajero cambia solo su perfil, y su `invitation_pending` pasa a false.
- [ ] **Step 2:** `npm run db:test` → Expected: FAIL (funciones inexistentes).
- [ ] **Step 3:** Implementar la migración.
- [ ] **Step 4:** `npm run db:reset && npm run db:test` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(db): add permission and user listing functions`.

---

### Task 3: Políticas RLS y protecciones

**Files:**
- Create: `supabase/migrations/20261205000003_rls_and_safeguards.sql`, `supabase/tests/003_rls.test.sql`

**Interfaces:**
- Consumes: `is_super_admin()` (Task 2).
- Produces: políticas según spec §7 y triggers:
  - `protect_own_fields` (before update en `profiles`): si `auth.uid() = old.id` y cambian `role_id` o `active` → `cannot_change_own_role_or_status`.
  - `protect_last_super_admin` (before update/delete en `profiles`): si la operación deja 0 super admins activos → `last_super_admin_required`. Debe bloquear las filas de super admins activos para que dos cambios simultáneos no la evadan.
  - `reject_super_admin_adjustments` (before insert/update en `user_permissions`): `super_admin_has_no_adjustments` si el usuario es super admin.
  - `clear_adjustments_on_promotion` (after update en `profiles`): al pasar a `super_admin`, borra sus `user_permissions`.

- [ ] **Step 1: Test que falla** — `003_rls.test.sql`, con super admins `sa` y `sa2` y cajeros `c1` y `c2`. Los conteos se filtran por esos cuatro ids, para no depender de otros usuarios locales:
  - como `c1`: ve solo su perfil; `update` del nombre de `c2` afecta 0 filas; `update` de su propio `role_id` **no lanza error, afecta 0 filas y su rol sigue siendo `cashier`**; `update` de `active` o `password_set` → `42501` (sin grant de columna); `insert into user_permissions` → `42501`; ve solo sus ajustes; ve los 3 roles; `insert into roles` → `42501`.
  - como anónimo: `select` de `profiles` → `42501`.
  - como `sa`: ve los 4 perfiles; cambia el rol de `c2`; inserta `revoke` para `c1`; un ajuste para `sa2` → `super_admin_has_no_adjustments`.
  - como `sa`, con `sa2` activo: cambiar su propio rol → `cannot_change_own_role_or_status`.
  - con `tests.as_admin()` (sin usuario autenticado, igual que la Edge Function): dejar a `sa` como único super admin activo y desactivarlo → `last_super_admin_required`. No se prueba como `sa`, porque `protect_own_fields` se ejecuta antes.
  - como `sa`: promover a `c1` elimina sus `user_permissions`.
- [ ] **Step 2:** `npm run db:test` → Expected: FAIL.
- [ ] **Step 3:** Implementar políticas (`to authenticated`) y triggers: `profiles` select `id = auth.uid() or public.is_super_admin()` y update `public.is_super_admin()` (`using` y `with check`), sin insert/delete para clientes; `user_permissions` select `user_id = auth.uid() or public.is_super_admin()` e insert/update/delete `public.is_super_admin()`; catálogos select `using (true)`, sin escritura.
- [ ] **Step 4:** `npm run db:reset && npm run db:test` → Expected: PASS (los 4 archivos).
- [ ] **Step 5:** Commit `feat(db): add RLS policies and super admin safeguards`.

---

### Task 4: Edge Function `admin-users` y plantillas de correo

**Files:**
- Create: `supabase/functions/admin-users/handler.ts`, `handler.test.ts`, `index.ts`, `supabase/templates/invitation.html`, `supabase/templates/recovery.html`
- Modify: `supabase/config.toml` (`[auth.email.template.invite]` y `[auth.email.template.recovery]` con `subject` en español y `content_path`), `package.json` (devDependency `deno`; script `"fn:test": "deno test supabase/functions"`), `.gitignore` (`supabase/functions/.env.local`)

**Interfaces:**
- Produces (contrato HTTP, `POST /functions/v1/admin-users`, header `Authorization: Bearer <jwt del usuario>`):
  ```ts
  type RoleCode = 'super_admin' | 'cashier' | 'meter_reader';
  type AdminUsersRequest =
    | { action: 'invite'; email: string; fullName: string; roleCode: RoleCode }
    | { action: 'resend_invitation' | 'deactivate' | 'reactivate' | 'send_password_reset'; userId: string };
  type AdminUsersResponse = { ok: true; userId?: string } | { ok: false; error: ErrorCode; message: string };
  type ErrorCode = 'unauthenticated' | 'forbidden' | 'invalid_data' | 'email_exists' | 'not_found' | 'last_super_admin' | 'own_account' | 'internal_error';
  ```
  Estados HTTP: 401 `unauthenticated`, 403 `forbidden`, 400 `invalid_data`, 409 `email_exists` / `last_super_admin` / `own_account`, 404 `not_found`, 500 `internal_error`. `message` siempre en español. CORS: responde `OPTIONS` y agrega `Access-Control-Allow-Origin` / `-Headers: authorization, content-type, apikey, x-client-info`.
- `handle(req: Request, deps: Dependencies): Promise<Response>` donde
  ```ts
  interface Dependencies {
    getCaller(jwt: string): Promise<{ id: string; isSuperAdmin: boolean } | null>; // null = jwt inválido
    admin: {                                                                       // cliente con service role
      invite(email: string, redirectTo: string): Promise<{ id: string } | { error: 'email_exists' | 'internal_error' }>;
      createProfile(id: string, fullName: string, roleCode: RoleCode): Promise<boolean>;
      deleteUser(id: string): Promise<void>;
      getUser(id: string): Promise<{ email: string; passwordSet: boolean } | null>;
      setActive(id: string, active: boolean): Promise<'ok' | 'last_super_admin' | 'not_found' | 'internal_error'>; // update profiles + ban_duration '876000h' / 'none'
      sendRecovery(email: string, redirectTo: string): Promise<boolean>;
    };
    appUrl: string; // env APP_URL; redirectTo = `${appUrl}/nueva-contrasena`
  }
  ```
  `index.ts` construye `Dependencies` con `createClient` (`npm:@supabase/supabase-js@2`) usando `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` y `APP_URL`, y llama `Deno.serve(req => handle(req, deps))`.
- `resend_invitation`: solo si `passwordSet` es false (si no, 400). Llama `invite`; si responde `email_exists`, el invitado ya abrió su enlace sin crear contraseña y Supabase no permite reinvitarlo: se envía `sendRecovery`, que lleva a la misma pantalla.

- [ ] **Step 1: Tests que fallan** — `handler.test.ts` con dependencias falsas (objetos con contadores):
  - sin `Authorization`, o `getCaller` → null → 401 `unauthenticated`.
  - llamador que no es super admin → 403 `forbidden` y ninguna llamada a `admin.*`.
  - `invite` con correo `not-an-email`, `fullName` vacío o `roleCode: 'other'` → 400 `invalid_data`.
  - `invite` válido (también con `meter_reader`) → 200 `{ ok: true, userId }`, `redirectTo = 'https://app.test/nueva-contrasena'` y `createProfile` con los datos.
  - `admin.invite` → `email_exists` → 409, `Ya existe un usuario con ese correo`.
  - `createProfile` → false → `deleteUser` llamado con el id y 500.
  - `deactivate` con `last_super_admin` → 409; con el propio id del llamador → 409 `own_account` y `setActive` no llamado.
  - `resend_invitation` con `email_exists` → llama `sendRecovery` y responde 200; con `passwordSet: true` → 400.
  - `send_password_reset` con id inexistente → 404.
  - `OPTIONS` → 204 con headers CORS.
- [ ] **Step 2:** `npm run fn:test` → Expected: FAIL (`handle` no existe).
- [ ] **Step 3:** Implementar `handler.ts` (sin imports de Deno ni de Supabase: solo tipos y lógica), luego `index.ts`. Plantillas: asuntos `Invitación a AquaCoop` y `Restablece tu contraseña de AquaCoop`, usando `{{ .ConfirmationURL }}`.
- [ ] **Step 4:** `npm run fn:test` → Expected: PASS. Prueba manual: `npx supabase functions serve admin-users --env-file supabase/functions/.env.local` (con `APP_URL=http://localhost:4200`) e invocar con `curl` usando el JWT de un super admin local → Expected: 200 y correo visible en la bandeja local.
- [ ] **Step 5:** Commit `feat(fn): add admin-users edge function and email templates`.

---

### Task 5: Documentación de instalación y despliegue del backend

**Files:**
- Modify: `README.md`

**Interfaces:** ninguna nueva.

- [ ] **Step 1:** Escribir en `README.md` (en español), secciones:
  1. **Desarrollo local:** requisitos (Node, Docker), `npm install`, `npm run db:start`, `npm run db:reset`, crear el super admin local (sección 6, en el Studio local; `db:reset` lo borra), `npx supabase functions serve admin-users --env-file supabase/functions/.env.local`, bandeja de correos local.
  2. **Pruebas:** `npm run db:test`, `npm run fn:test`.
  3. **Proyecto hospedado:** `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`, `npx supabase functions deploy admin-users`, `npx supabase secrets set APP_URL=<url de producción>`.
  4. **Auth en el panel:** desactivar registro público, `Site URL` y `Redirect URLs` (`<url>/nueva-contrasena`), largo mínimo de contraseña 8, plantillas (copiar desde `supabase/templates/`).
  5. **SMTP propio (obligatorio en producción):** dónde se configura (Authentication → Emails → SMTP Settings), datos necesarios (host, puerto, usuario, contraseña, remitente) y aviso del límite del correo incluido.
  6. **Primer super administrador:** en Authentication → Users → "Add user", crear el usuario con correo y contraseña, ya confirmado; luego, en el SQL editor: `insert into public.profiles (id, full_name, role_id, password_set) values ('<uuid>', '<nombre>', 1, true);`.
- [ ] **Step 2:** Verificar: seguir la sección 1 desde cero (`npx supabase stop --no-backup && npm run db:start && npm run db:reset`; borra la base local), crear el super admin y pedir una sesión con `curl` a `POST /auth/v1/token?grant_type=password` (header `apikey` con la publishable key local). Expected: 200 con `access_token`.
- [ ] **Step 3:** Commit `docs: add local setup and Supabase deployment guide`.

> El despliegue al proyecto hospedado (secciones 3 a 6) lo ejecuta el usuario con sus credenciales; el implementador no hace `link`/`push`/`deploy` sin confirmación explícita.
