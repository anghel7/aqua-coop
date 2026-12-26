# Autenticación (backend: Supabase) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Base de datos, seguridad y operaciones de usuarios en Supabase: roles con permisos ajustables por usuario, protección con RLS e invitación del personal por correo.

**Architecture:** Supabase (Postgres + Auth + Edge Functions) es la fuente de verdad: tablas de roles/permisos/ajustes, función `has_permission()` usada por RLS, y una Edge Function para operaciones de Auth admin.

**Tech Stack:** Supabase CLI + Docker (stack local), Postgres, pgTAP (`supabase test db`), Deno (vía paquete npm `deno`) para Edge Functions.

**Spec:** `docs/superpowers/specs/2026-12-05-auth-design.md`

**Plan relacionado:** `docs/superpowers/plans/2026-12-05-auth-frontend.md`. Este plan va primero y no depende del frontend.

## Global Constraints

- **Idioma:** archivos, carpetas, tablas, columnas, funciones, triggers, códigos, tipos, pruebas y commits en inglés. En español solo lo que ve el usuario: correos, `message` de la Edge Function, y los valores `roles.name`, `permissions.description` y `permissions.module_label`.
- La clave secreta **solo** existe en Edge Functions (variable de entorno del runtime). Nunca en `src/`.
- Usar las claves nuevas de Supabase (publishable y secret). No usar `SUPABASE_ANON_KEY` ni `SUPABASE_SERVICE_ROLE_KEY`: Supabase las retira a principios de 2027.
- RLS activado en todas las tablas de `public`, con `grant` explícitos. Funciones `SECURITY DEFINER` con `set search_path = ''`, nombres calificados y `revoke execute ... from public, anon`.
- Roles: 1 `super_admin` (`Super administrador`), 2 `cashier` (`Administrador (Cajero)`), 3 `meter_reader` (`Lector de medidores`).
- **`super_admin` es solo para quien creó el sistema.** Se asigna a mano con SQL en el panel de Supabase; ni la aplicación ni la Edge Function pueden darlo. El personal de la OTB usa los otros roles.
- Formato de permisos: `module.action`. Catálogo inicial: `users.manage` (`assignable = false`). `cashier` y `meter_reader` empiezan sin permisos; cada módulo futuro agrega los suyos por migración.
- Los errores lanzados por triggers usan un código estable en inglés como mensaje (tabla del contrato); el frontend los traduce.
- Contraseña mínima: 8 caracteres.
- Los enlaces de invitación y de recuperación vencen a las 24 horas (`otp_expiry: 86400`; por defecto sería 1 hora).
- **Nada borra usuarios de Auth**, ni siquiera al deshacer una invitación fallida: borrar en Auth también borra el perfil y sus permisos.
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
| Enlaces de correo hacia `<url de la app>/new-password` | Task 1 y 4 |

**Cómo se ve un rechazo:** un `insert` no permitido falla con `42501`. Un `update` o `delete` filtrado por RLS **no da error: afecta 0 filas**. El frontend debe comprobar las filas devueltas.

| Error de trigger | Significado |
|---|---|
| `permission_not_assignable` | El permiso no se puede ajustar por usuario |
| `cannot_change_own_role_or_status` | Nadie cambia su propio rol o estado |
| `last_super_admin_required` | Debe quedar un super administrador activo |
| `super_admin_has_no_adjustments` | Un super administrador no admite ajustes |
| `super_admin_not_assignable` | El rol de super administrador no se da desde la aplicación |

## Review Focus

1. **Escalada de privilegios** → un cajero no puede cambiar su rol, sus permisos ni los de otros; y nadie puede dar el rol `super_admin` desde la aplicación. (Task 3 y 4)
2. **Permiso revocado o usuario desactivado** → `has_permission()` devuelve `false` de inmediato. (Task 2)
3. **Invitado que no creó su contraseña** → sigue como invitación pendiente aunque haya abierto el enlace, y se le puede enviar otro. (Task 2 y 4)
4. **Invitar un correo ya registrado, aunque siga pendiente** → 409 con `Ya existe un usuario con ese correo`, sin enviar otro correo ni tocar al usuario existente. (Task 2 y 4)
5. **Último super administrador** → nunca queda el sistema sin uno activo. (Task 3 y 4)
6. **Desactivar que falla a la mitad** → la persona ya no tiene acceso a los datos, y repetir la acción la completa. (Task 4)
7. **Producción sin datos iniciales** → roles y permisos llegan con `db push`, porque están en una migración. (Task 1)

---

## Estructura de archivos

```
supabase/
  config.jsonc                                  # Task 1, Task 4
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
README.md, README.es.md                                   # guía del backend en inglés y su traducción (Task 5)
```

No hay `seed.sql`: `supabase db push` no lo aplica por defecto, así que los datos iniciales van en la migración.

---

### Task 1: Stack local de Supabase y esquema base

**Files:**
- Create: `supabase/config.jsonc` (vía `npx supabase init`), `supabase/migrations/20261205000001_auth_schema.sql`, `supabase/tests/000_setup.test.sql`, `supabase/tests/001_schema.test.sql`
- Modify: `package.json` (devDependency `supabase`; scripts `db:start`, `db:reset`, `db:test`)

**Interfaces:**
- Produces (tablas en `public`):
  - `roles(id smallint, code text unique, name text)`
  - `permissions(id smallint, code text unique, description text, module text, module_label text, assignable boolean default true)`
  - `role_permissions(role_id, permission_id)`, PK compuesta
  - `profiles(id uuid → auth.users on delete cascade, full_name text not null check (btrim(full_name) <> ''), role_id smallint, active boolean default true, password_set boolean default false, created_at timestamptz, updated_at timestamptz)`
  - `user_permissions(user_id uuid, permission_id smallint, type text check (type in ('grant','revoke')))`, PK `(user_id, permission_id)`
  - Todas las columnas son `not null`. Un rol o permiso en uso no se puede borrar (`23503`); borrar un usuario de Auth borra su perfil y sus ajustes.
- Produces (datos en la migración): los tres roles y el permiso 1 `users.manage` (`module = 'users'`, `module_label = 'Usuarios'`, `description = 'Gestionar usuarios'`, `assignable = false`).
- Produces (helpers, esquema `tests`): `tests.create_user(p_email text, p_role text) returns uuid` (inserta en `auth.users` y `profiles`), `tests.as_user(p_id uuid)` (rol `authenticated` y `request.jwt.claims` con `sub`), `tests.as_anon()`, `tests.as_admin()` (vuelve a `postgres`, sin claims). Los helpers deben poder ejecutarse también después de cambiar de rol.

- [x] **Step 1:** `npm i -D supabase`, `npx supabase init`. En `config.jsonc` (la CLI 3 usa este formato en vez de `config.toml`): en `auth`, `minimum_password_length: 8`, `enable_signup: false`, `site_url: "http://localhost:4200"`, `additional_redirect_urls: ["http://localhost:4200/new-password"]`; en `db.seed`, `enabled: false`. En `auth.email`: `otp_expiry: 86400`, y no desactivar `enabled`, porque deshabilita el ingreso por correo. En `analytics`, `enabled: false`: en Windows su recolector de registros necesita abrir el puerto 2375 de Docker sin contraseña; los registros se ven con `docker logs`. Scripts: `"db:start": "supabase start"`, `"db:reset": "supabase db reset"`, `"db:test": "supabase test db"`. Ejecutar `npm run db:start` → Expected: muestra API URL, publishable key y URL de la bandeja de correo local.
- [x] **Step 2:** `000_setup.test.sql`: crea la extensión `pgtap` y el esquema `tests` con sus helpers **fuera** de la transacción, y termina con una prueba mínima (`begin; select plan(1); select ok(true, 'helpers installed'); select * from finish(); rollback;`). Es el único archivo que persiste cambios, y solo en la base local; se ejecuta primero por orden alfabético.
- [x] **Step 3: Test que falla** — `001_schema.test.sql` (`begin; select plan(n); ... select * from finish(); rollback;`, igual que los siguientes):
  - `has_table` para las 5 tablas; `col_is_pk('public','user_permissions', array['user_id','permission_id'])`.
  - Códigos de `roles` ordenados por id = `super_admin`, `cashier`, `meter_reader`; existe `users.manage` con `assignable = false`.
  - Insertar `user_permissions` con `type = 'other'` → `23514`.
  - Cambiar `profiles.full_name` a `'   '` → `23514`.
  - Insertar `user_permissions` con `users.manage` → `permission_not_assignable`.
  - Las 5 tablas tienen `relrowsecurity = true`.
  - Las 5 tablas no tienen columnas que acepten `null`; borrar un rol o un permiso en uso → `23503`; borrar el usuario de Auth borra su perfil y sus ajustes.
  - Editar un perfil actualiza `updated_at`; `anon` no puede leer ninguna tabla; `authenticated` puede editar `full_name` y `role_id`, pero no `active` ni `password_set`.
- [x] **Step 4:** `npm run db:test` → Expected: FAIL (tablas inexistentes).
- [x] **Step 5:** Escribir la migración: tablas, trigger `check_permission_assignable` (before insert/update en `user_permissions`), trigger que mantiene `updated_at`, RLS en todas, datos iniciales y permisos de tabla:
  - revocar todo a `anon` y `authenticated` en las 5 tablas; dar todo a `service_role`;
  - a `authenticated`: `select` en las 5; `update (full_name, role_id)` en `profiles`; `insert, update, delete` en `user_permissions`. Así `active` y `password_set` no se pueden escribir desde el cliente.
- [x] **Step 6:** `npm run db:reset && npm run db:test` → Expected: PASS.
- [x] **Step 7:** Commit `feat(db): add roles, permissions and profiles schema`.

---

### Task 2: Funciones de permisos

**Files:**
- Create: `supabase/migrations/20261205000002_permission_functions.sql`, `supabase/tests/002_functions.test.sql`

**Interfaces:**
- Consumes: tablas y helpers de Task 1.
- Produces (todas `security definer`, `set search_path = ''`, ejecutables solo por `authenticated`, salvo `staff_email_exists`; las de lectura, `stable`):
  - `public.is_super_admin() returns boolean` — `auth.uid()` tiene rol `super_admin` y está activo.
  - `public.has_permission(p_code text) returns boolean` — `true` si es super admin activo; si no, `(rol ∪ grant) − revoke`; `false` si está inactivo o sin perfil.
  - `public.my_permissions() returns text[]` — permisos efectivos del llamador, ordenados (super admin: todos los códigos).
  - `public.list_users() returns table(id uuid, full_name text, email text, role_code text, active boolean, invitation_pending boolean, last_sign_in timestamptz)` — lanza `42501` si no es super admin; `invitation_pending = not password_set`. Convertir `auth.users.email` con `::text`, porque es `varchar` y no coincide con el tipo declarado.
  - `public.mark_password_set() returns void` — pone `password_set = true` solo en el perfil del llamador. Se necesita porque Supabase no distingue una sesión abierta con la invitación de una normal.
  - `public.staff_email_exists(p_email text) returns boolean` — `true` si hay un **perfil** cuyo usuario de Auth tiene ese correo, sin distinguir mayúsculas. Ejecutable **solo** por `service_role`; la usa la Edge Function antes de invitar. Mira el perfil y no solo Auth, para poder repetir una invitación que falló antes de crear el perfil.

- [x] **Step 1: Test que falla** — `002_functions.test.sql`. Insertar los permisos de prueba `tests.view`, `tests.edit` y `tests.extra`, y asignar los dos primeros a `cashier`:
  - cajero sin ajustes: `has_permission('tests.view')` = true; `has_permission('users.manage')` = false.
  - con `revoke` de `tests.view`: false; `my_permissions()` = `{tests.edit}`.
  - con `grant` de `tests.extra`: true.
  - cajero inactivo: `has_permission('tests.edit')` = false y `my_permissions()` = `{}`.
  - `meter_reader` sin ajustes: `my_permissions()` = `{}`.
  - super admin: `has_permission('any.thing')` = true; `my_permissions()` contiene `users.manage`.
  - anónimo: ejecutar `has_permission` → `42501`.
  - `list_users()` como cajero → `42501`; como super admin devuelve los usuarios creados por la prueba.
  - `mark_password_set()` como cajero cambia solo su perfil, y su `invitation_pending` pasa a false.
  - `staff_email_exists`: como `service_role`, true para el correo de un usuario con perfil (también escrito en mayúsculas y también si está pendiente) y false para un usuario de Auth sin perfil; como cajero → `42501`.
- [x] **Step 2:** `npm run db:test` → Expected: FAIL (funciones inexistentes).
- [x] **Step 3:** Implementar la migración.
- [x] **Step 4:** `npm run db:reset && npm run db:test` → Expected: PASS.
- [x] **Step 5:** Commit `feat(db): add permission and user listing functions`.

---

### Task 3: Políticas RLS y protecciones

**Files:**
- Create: `supabase/migrations/20261205000003_rls_and_safeguards.sql`, `supabase/tests/003_rls.test.sql`

**Interfaces:**
- Consumes: `is_super_admin()` (Task 2).
- Produces: políticas según spec §7 y triggers:
  - `protect_own_fields` (before update en `profiles`): si `auth.uid() = old.id` y cambian `role_id` o `active` → `cannot_change_own_role_or_status`.
  - `protect_last_super_admin` (after update/delete en `profiles`): si la operación deja 0 super admins activos → `last_super_admin_required`. Se ejecuta después del cambio para cubrir ediciones de varias filas, y usa un bloqueo (`pg_advisory_xact_lock`) para que dos cambios simultáneos no la evadan.
  - `reject_super_admin_adjustments` (before insert/update en `user_permissions`): `super_admin_has_no_adjustments` si el usuario es super admin.
  - `reject_super_admin_promotion` (before insert/update en `profiles`): si hay un usuario autenticado (`auth.uid()` no es null) y la fila pasa a tener el rol `super_admin` → `super_admin_not_assignable`. Editar el nombre de quien ya lo tiene sigue permitido.
  - `clear_adjustments_on_promotion` (after update en `profiles`): al pasar a `super_admin` (solo posible con SQL), borra sus `user_permissions`.

- [x] **Step 1: Test que falla** — `003_rls.test.sql`, con super admins `sa` y `sa2` y cajeros `c1` y `c2`. Los conteos se filtran por esos cuatro ids, para no depender de otros usuarios locales:
  - como `c1`: ve solo su perfil; `update` del nombre de `c2` afecta 0 filas; `update` de su propio `role_id` **no lanza error, afecta 0 filas y su rol sigue siendo `cashier`**; `update` de `active` o `password_set` → `42501` (sin grant de columna); `insert into user_permissions` → `42501`; ve solo sus ajustes; ve los 3 roles; `insert into roles` → `42501`.
  - como anónimo: `select` de `profiles` → `42501`.
  - como `sa`: ve los 4 perfiles; cambia el rol de `c2`; inserta `revoke` para `c1`; un ajuste para `sa2` → `super_admin_has_no_adjustments`.
  - como `sa`, con `sa2` activo: cambiar su propio rol → `cannot_change_own_role_or_status`.
  - con `tests.as_admin()` (sin usuario autenticado, igual que la Edge Function): dejar a `sa` como único super admin activo y desactivarlo → `last_super_admin_required`. No se prueba como `sa`, porque `protect_own_fields` se ejecuta antes.
  - como `sa`: promover a `c1` a `super_admin` → `super_admin_not_assignable`; cambiar el nombre de `sa2` funciona.
  - con `tests.as_admin()`: promover a `c1` funciona y elimina sus `user_permissions`.
- [x] **Step 2:** `npm run db:test` → Expected: FAIL.
- [x] **Step 3:** Implementar políticas (`to authenticated`) y triggers: `profiles` select `id = (select auth.uid()) or (select public.is_super_admin())` y update `(select public.is_super_admin())` (`using` y `with check`), sin insert/delete para clientes; `user_permissions` select `user_id = (select auth.uid()) or (select public.is_super_admin())` e insert/update/delete `(select public.is_super_admin())`; catálogos select `using (true)`, sin escritura. El `(select ...)` hace que Postgres evalúe la función una vez por consulta y no por fila.
- [x] **Step 4:** `npm run db:reset && npm run db:test` → Expected: PASS (los 4 archivos).
- [x] **Step 5:** Commit `feat(db): add RLS policies and super admin safeguards`.

---

### Task 4: Edge Function `admin-users` y plantillas de correo

**Files:**
- Create: `supabase/functions/admin-users/handler.ts`, `handler.test.ts`, `index.ts`, `deno.json` (aísla la función del `package.json` de Angular), `supabase/templates/invitation.html`, `supabase/templates/recovery.html`
- Modify: `supabase/config.jsonc` (`auth.email.template.invite` y `auth.email.template.recovery` con `subject` en español y `content_path`), `package.json` (devDependency `deno`; script `"fn:test": "deno test --no-lock --config supabase/functions/admin-users/deno.json supabase/functions"`), `.gitignore` (`supabase/functions/.env.local`)

**Interfaces:**
- Produces (contrato HTTP, `POST /functions/v1/admin-users`, header `Authorization: Bearer <jwt del usuario>`):
  ```ts
  type StaffRoleCode = 'cashier' | 'meter_reader'; // super_admin no se puede invitar
  type AdminUsersRequest =
    | { action: 'invite'; email: string; fullName: string; roleCode: StaffRoleCode }
    | { action: 'resend_invitation' | 'deactivate' | 'reactivate' | 'send_password_reset'; userId: string };
  type AdminUsersResponse = { ok: true; userId?: string } | { ok: false; error: ErrorCode; message: string };
  type ErrorCode = 'unauthenticated' | 'forbidden' | 'invalid_data' | 'email_exists' | 'not_found' | 'last_super_admin' | 'own_account' | 'user_inactive' | 'internal_error';
  ```
  Estados HTTP: 401 `unauthenticated`, 403 `forbidden`, 400 `invalid_data`, 409 `email_exists` / `last_super_admin` / `own_account` / `user_inactive`, 404 `not_found`, 500 `internal_error`. `message` siempre en español. CORS: responde `OPTIONS` y agrega a todas las respuestas, también las de error, `Access-Control-Allow-Origin` con el origen de `appUrl` (nunca `*`) y `-Headers: authorization, content-type, apikey, x-client-info`.
- `handle(req: Request, deps: Dependencies): Promise<Response>` donde
  ```ts
  interface Dependencies {
    getCaller(jwt: string): Promise<{ id: string; isSuperAdmin: boolean } | null>; // null = jwt inválido
    admin: {                                                                       // cliente con la clave secreta
      staffEmailExists(email: string): Promise<boolean>; // rpc staff_email_exists; lanza si falla la consulta
      invite(email: string, redirectTo: string): Promise<{ id: string } | { error: 'email_exists' | 'internal_error' }>;
      createProfile(id: string, fullName: string, roleCode: StaffRoleCode): Promise<'ok' | 'already_exists' | 'internal_error'>; // already_exists = 23505
      getUser(id: string): Promise<{ email: string; active: boolean; passwordSet: boolean } | null>;
      setProfileActive(id: string, active: boolean): Promise<'ok' | 'last_super_admin' | 'internal_error'>;
      setBanned(id: string, banned: boolean): Promise<boolean>; // ban_duration '876000h' / 'none'
      sendRecovery(email: string, redirectTo: string): Promise<boolean>;
    };
    appUrl: string; // env APP_URL; redirectTo = `${appUrl}/new-password`
  }
  ```
  `index.ts` construye `Dependencies` con `createClient` (`npm:@supabase/supabase-js@2`) usando `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS` y `APP_URL`, y llama `Deno.serve(req => handle(req, deps))`. Las dos variables de claves son un JSON por nombre: `JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default']`. `getCaller` valida el token con `auth.getUser(jwt)` y lee rol y estado de `profiles`; un perfil inactivo no es super admin. Mantener `verify_jwt = true` (valor por defecto) para `admin-users`.
- `handle` captura cualquier excepción de las dependencias y responde 500 `internal_error`, sin mostrar el detalle.
- `invite`: recorta `email` y `fullName`, y pasa el correo a minúsculas, antes de validar. Orden: `staffEmailExists` → 409 si es true; `admin.invite`; `createProfile`. La comprobación previa es necesaria porque **Supabase no da error al invitar un correo pendiente**: devuelve el mismo usuario. Si `createProfile` responde `already_exists` (dos invitaciones a la vez) → 409; si responde `internal_error` → 500 con `No se pudo completar la invitación. Inténtalo de nuevo.` No se borra nada: el usuario de Auth sin perfil no tiene ningún permiso, y al repetir la invitación se crea su perfil.
- `deactivate`: primero `setProfileActive(false)`, que corta el acceso a los datos, y luego `setBanned(true)`. `reactivate`: primero `setBanned(false)` y luego `setProfileActive(true)`. Si falla un paso → 500, no se ejecuta el siguiente, y repetir la acción la completa, aunque el perfil ya tenga ese estado.
- `resend_invitation` y `send_password_reset` con un usuario inactivo → 409 `user_inactive`, `El usuario está desactivado. Reactívalo primero.`
- Toda acción con `userId` llama antes a `getUser`; si devuelve null → 404.
- `resend_invitation`: solo si `passwordSet` es false (si no, 400). Llama `invite`; si responde `email_exists`, el invitado ya abrió su enlace sin crear contraseña y Supabase no permite reinvitarlo: se envía `sendRecovery`, que lleva a la misma pantalla.

- [x] **Step 1: Tests que fallan** — `handler.test.ts` con dependencias falsas (objetos con contadores):
  - sin `Authorization`, o `getCaller` → null → 401 `unauthenticated`.
  - llamador que no es super admin → 403 `forbidden` y ninguna llamada a `admin.*`.
  - `invite` con correo `not-an-email`, `fullName` vacío o `roleCode` igual a `'other'` o `'super_admin'` → 400 `invalid_data`.
  - `invite` válido (también con `meter_reader`) → 200 `{ ok: true, userId }`, `redirectTo = 'https://app.test/new-password'` y `createProfile` con los datos.
  - `invite` con `'  Ana@Test.COM '` → `staffEmailExists` y `admin.invite` reciben `ana@test.com`.
  - `staffEmailExists` → true → 409, `Ya existe un usuario con ese correo`, y ni `admin.invite` ni `createProfile` se llaman. *(Review Focus 4)*
  - `admin.invite` → `email_exists` → 409 con el mismo mensaje.
  - `createProfile` → `already_exists` → 409; → `internal_error` → 500. Repetir la invitación después del 500 → 200.
  - una dependencia que lanza una excepción → 500 `internal_error` con headers CORS.
  - `deactivate` con `last_super_admin` → 409; con el propio id del llamador → 409 `own_account`; en ambos casos `setBanned` no se llama.
  - `deactivate` llama `setProfileActive` y luego `setBanned`; `reactivate`, al revés. *(Review Focus 6)*
  - `deactivate` con `setBanned` → false → 500; al repetirla con el perfil ya inactivo → 200.
  - `reactivate` con `setBanned` → false → 500 y `setProfileActive` no llamado.
  - `resend_invitation` con `email_exists` → llama `sendRecovery` y responde 200; con `passwordSet: true` → 400.
  - `resend_invitation` y `send_password_reset` con usuario inactivo → 409 `user_inactive` y ningún correo enviado.
  - `send_password_reset` con id inexistente → 404.
  - `OPTIONS` → 204 con headers CORS y `Access-Control-Allow-Origin: https://app.test`.
- [x] **Step 2:** `npm run fn:test` → Expected: FAIL (`handle` no existe).
- [x] **Step 3:** Implementar `handler.ts` (sin imports de Deno ni de Supabase: solo tipos y lógica), luego `index.ts`. Plantillas: asuntos `Invitación a AquaCoop` y `Restablece tu contraseña de AquaCoop`, usando `{{ .ConfirmationURL }}`.
- [x] **Step 4:** `npm run fn:test` → Expected: PASS. Prueba manual: `npx supabase functions serve admin-users --env-file supabase/functions/.env.local` (con `APP_URL=http://localhost:4200`) e invocar con `curl` usando el JWT de un super admin local → Expected: 200 y correo visible en la bandeja local. Repetir la misma invitación → 409, y el usuario sigue en la lista. Si el stack local no entrega `SUPABASE_PUBLISHABLE_KEYS` y `SUPABASE_SECRET_KEYS`, detenerse y avisar; no volver a las claves antiguas.
- [x] **Step 5:** Commit `feat(fn): add admin-users edge function and email templates`.

---

### Task 5: Documentación de instalación y despliegue del backend

**Files:**
- Modify: `README.md` (inglés, versión principal)
- Create: `README.es.md` (traducción; mismas secciones y comandos)

**Interfaces:** ninguna nueva.

- [x] **Step 1:** Escribir `README.md` en inglés y, una vez probado, traducirlo en `README.es.md`. Secciones:
  1. **Desarrollo local:** requisitos (Node, Docker), `npm install`, `npm run db:start`, `npm run db:reset`, crear el super admin local (sección 6, en el Studio local; `db:reset` lo borra), `npx supabase functions serve admin-users --env-file supabase/functions/.env.local`, bandeja de correos local.
  2. **Pruebas:** `npm run db:test`, `npm run fn:test`.
  3. **Proyecto hospedado:** `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`, `npx supabase functions deploy admin-users`, `npx supabase secrets set APP_URL=<url de producción>`.
  4. **Auth en el panel:** desactivar registro público, `Site URL` y `Redirect URLs` (`<url>/new-password`), largo mínimo de contraseña 8, vencimiento de enlaces en 86400 segundos (Email OTP Expiration), plantillas (copiar desde `supabase/templates/`).
  5. **SMTP propio (obligatorio en producción):** dónde se configura (Authentication → Emails → SMTP Settings), datos necesarios (host, puerto, usuario, contraseña, remitente) y aviso del límite del correo incluido.
  6. **Super administrador (quien creó el sistema):** en Authentication → Users → "Add user", crear el usuario con correo y contraseña, ya confirmado; luego, en el SQL editor: `insert into public.profiles (id, full_name, role_id, password_set) values ('<uuid>', '<nombre>', 1, true);`.
  7. **Problema poco frecuente:** si una invitación falló a la mitad y la persona ya abrió el enlace, al reinvitarla dirá que el correo ya existe, pero no aparecerá en la lista de usuarios. Se resuelve borrando ese usuario **sin perfil** en Authentication → Users e invitándolo otra vez.
- [x] **Step 2:** Verificar: seguir la sección 1 desde cero (`npx supabase stop --no-backup && npm run db:start && npm run db:reset`; borra la base local), crear el super admin y pedir una sesión con `curl` a `POST /auth/v1/token?grant_type=password` (header `apikey` con la publishable key local). Expected: 200 con `access_token`.
- [x] **Step 3:** Commit `docs: add local setup and Supabase deployment guide`.

> El despliegue al proyecto hospedado (secciones 3 a 6) lo ejecuta el usuario con sus credenciales; el implementador no hace `link`/`push`/`deploy` sin confirmación explícita.
