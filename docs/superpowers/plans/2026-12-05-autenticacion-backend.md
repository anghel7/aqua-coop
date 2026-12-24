# Autenticación (backend: Supabase) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Base de datos, seguridad y operaciones de usuarios en Supabase: roles con permisos ajustables por usuario, protección con RLS e invitación de cajeros por correo.

**Architecture:** Supabase (Postgres + Auth + Edge Functions) es la fuente de verdad: tablas de roles/permisos/ajustes, función `tiene_permiso()` usada por RLS, y una Edge Function para operaciones de Auth admin.

**Tech Stack:** Supabase CLI + Docker (stack local), Postgres, pgTAP (`supabase test db`), Deno (vía paquete npm `deno`) para Edge Functions.

**Spec:** `docs/superpowers/specs/2026-12-05-autenticacion-design.md`

**Plan relacionado:** `docs/superpowers/plans/2026-12-05-autenticacion-frontend.md`. Este plan va primero y no depende del frontend.

## Correcciones pendientes (resolver antes de ejecutar)

- [ ] **Task 1 y 5:** `supabase db push` no aplica `seed.sql` por defecto; roles y permisos iniciales deben ir en una migración.
- [ ] **Task 3:** el cajero que intenta cambiar su propio rol afecta 0 filas por RLS, sin lanzar error; ajustar esa prueba.
- [ ] **Task 3:** `proteger_campos_propios` se ejecuta antes que `proteger_ultimo_super_admin` (orden alfabético); probar la segunda protección desde una conexión administrativa.
- [ ] **Task 1:** `supabase test db` probablemente ejecute `helpers.sql` como prueba; confirmarlo y moverlo fuera de `supabase/tests/`.
- [ ] **Decisión del usuario:** ¿se agrega ahora el rol de lector?

## Global Constraints

- La clave secreta / `service_role` **solo** existe en Edge Functions (variable de entorno del runtime). Nunca en `src/`.
- RLS activado en todas las tablas de `public`. Funciones `SECURITY DEFINER` con `set search_path = ''` y nombres calificados.
- Códigos de rol: `super_admin`, `cajero`. Nombres: `Super administrador`, `Administrador (Cajero)`.
- Formato de permisos: `modulo.accion`. Catálogo inicial: `usuarios.gestionar` (`asignable = false`).
- Contraseña mínima: 8 caracteres (Supabase Auth `minimum_password_length = 8`).
- Los usuarios no se borran: se desactivan (`perfiles.activo = false` + ban en Auth).
- Textos de correos y mensajes de error en español.
- Commits: mensajes en español con prefijo convencional, terminando en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Contrato con el frontend

El frontend depende de estas piezas. Si cambia un nombre, parámetro o respuesta, actualizar también el plan de frontend.

| Pieza | Definida en |
|---|---|
| Tablas `roles`, `permisos`, `rol_permisos`, `perfiles`, `usuario_permisos` | Task 1 |
| `mis_permisos()` y `listar_usuarios()` | Task 2 |
| Políticas RLS; el rechazo por permisos usa el código `42501` | Task 3 |
| Edge Function `admin-usuarios`: solicitudes, respuestas y códigos de error | Task 4 |
| Enlaces de correo hacia `<url de la app>/nueva-contrasena` | Task 1 y 4 |

## Review Focus

1. **Escalada de privilegios** → un cajero no puede cambiar su rol, sus permisos ni los de otros. (Tests en Task 3.)
2. **Permiso revocado o usuario desactivado** → `tiene_permiso()` devuelve `false` de inmediato. (Tests en Task 2.)
3. **Invitar un correo ya registrado** → la Edge Function responde 409 con `Ya existe un usuario con ese correo`. (Test en Task 4.)
4. **Último super administrador** → nunca queda el sistema sin uno activo. (Tests en Task 3 y Task 4.)

---

## Estructura de archivos

```
supabase/
  config.toml                         # generado por `supabase init`, ajustado (Task 1, 4)
  migrations/
    20261205000001_esquema_auth.sql   # tablas + trigger asignable (Task 1)
    20261205000002_funciones_permisos.sql  # tiene_permiso, es_super_admin, mis_permisos, listar_usuarios (Task 2)
    20261205000003_rls_y_protecciones.sql  # políticas + triggers de protección (Task 3)
  seed.sql                            # roles, permisos, rol_permisos (Task 1)
  tests/
    01_esquema.test.sql               # (Task 1)
    02_funciones.test.sql             # (Task 2)
    03_rls.test.sql                   # (Task 3)
    helpers.sql                       # crear_usuario_prueba(), como_usuario() (Task 1)
  templates/
    invitacion.html, recuperacion.html   # plantillas en español (Task 4)
  functions/
    admin-usuarios/
      index.ts                        # Deno.serve → manejar() (Task 4)
      manejar.ts                      # lógica pura con dependencias inyectadas (Task 4)
      manejar.test.ts                 # deno test (Task 4)
README.md                             # secciones de backend (Task 5)
```

---

### Task 1: Stack local de Supabase y esquema base

**Files:**
- Create: `supabase/config.toml` (vía `npx supabase init`), `supabase/migrations/20261205000001_esquema_auth.sql`, `supabase/seed.sql`, `supabase/tests/helpers.sql`, `supabase/tests/01_esquema.test.sql`
- Modify: `package.json` (devDependency `supabase`; scripts `db:start`, `db:reset`, `db:test`)

**Interfaces:**
- Produces: tablas `public.roles(id smallint, codigo text, nombre text)`, `public.permisos(id smallint, codigo text, descripcion text, modulo text, asignable boolean)`, `public.rol_permisos(rol_id, permiso_id)`, `public.perfiles(id uuid, nombre_completo text, rol_id smallint, activo boolean, creado_en, actualizado_en)`, `public.usuario_permisos(usuario_id uuid, permiso_id smallint, tipo text)` según spec §7. Seed: `roles` id 1 `super_admin`, id 2 `cajero`; `permisos` id 1 `usuarios.gestionar` (`modulo='usuarios'`, `asignable=false`), sin filas en `rol_permisos` para cajero.
- Produces (helpers de test, en `supabase/tests/helpers.sql`, incluido con `\ir helpers.sql` al inicio de cada test): `tests.crear_usuario(p_correo text, p_rol text) returns uuid` (inserta en `auth.users` y `perfiles`), `tests.como_usuario(p_id uuid)` (setea `role authenticated` y `request.jwt.claims` con `sub`), `tests.como_anonimo()`.

- [ ] **Step 1:** `npm i -D supabase`, `npx supabase init`, en `config.toml` poner `[auth] minimum_password_length = 8`, `enable_signup = false`, `site_url = "http://localhost:4200"`, `additional_redirect_urls = ["http://localhost:4200/nueva-contrasena"]`. Agregar scripts: `"db:start": "supabase start"`, `"db:reset": "supabase db reset"`, `"db:test": "supabase test db"`. Ejecutar `npm run db:start` → Expected: muestra API URL, anon/publishable key y Mailpit/Inbucket URL.
- [ ] **Step 2: Test que falla** — `01_esquema.test.sql` con pgTAP (`begin; select plan(n); ... select * from finish(); rollback;`):
  - `has_table` para las 5 tablas; `col_is_pk('public','usuario_permisos', array['usuario_id','permiso_id'])`.
  - `results_eq('select codigo from public.roles order by id', array['super_admin','cajero'])`.
  - `throws_ok` al insertar `usuario_permisos` con `tipo = 'otro'` (check constraint, `23514`).
  - `throws_ok` al insertar `usuario_permisos` con el permiso `usuarios.gestionar` (`asignable=false`) → mensaje `permiso no asignable`.
  - Para las 5 tablas: `ok((select relrowsecurity from pg_class where oid = 'public.<tabla>'::regclass))`.
- [ ] **Step 3:** `npm run db:test` → Expected: FAIL (tablas inexistentes).
- [ ] **Step 4:** Escribir la migración (tablas, FKs `perfiles.id → auth.users(id) on delete cascade`, check de `tipo`, trigger `before insert or update` en `usuario_permisos` que lanza `permiso no asignable` si `permisos.asignable = false`, trigger que mantiene `actualizado_en`, `enable row level security` en todas) y `seed.sql`.
- [ ] **Step 5:** `npm run db:reset && npm run db:test` → Expected: PASS.
- [ ] **Step 6:** Commit `feat(db): esquema de roles, permisos y perfiles`.

---

### Task 2: Funciones de permisos

**Files:**
- Create: `supabase/migrations/20261205000002_funciones_permisos.sql`, `supabase/tests/02_funciones.test.sql`

**Interfaces:**
- Consumes: tablas y helpers de Task 1.
- Produces (todas `security definer`, `stable`, `set search_path = ''`, `grant execute ... to authenticated`):
  - `public.es_super_admin() returns boolean` — `auth.uid()` tiene rol `super_admin` y `activo`.
  - `public.tiene_permiso(p_codigo text) returns boolean` — `true` si super admin activo; si no, `(rol ∪ conceder) − revocar`, `false` si inactivo o sin perfil.
  - `public.mis_permisos() returns text[]` — permisos efectivos del llamador (super admin: todos los códigos), ordenados.
  - `public.listar_usuarios() returns table(id uuid, nombre_completo text, correo text, rol_codigo text, activo boolean, invitacion_pendiente boolean, ultimo_ingreso timestamptz)` — lanza `42501` si no es super admin; `invitacion_pendiente = (auth.users.last_sign_in_at is null)`.

- [ ] **Step 1: Test que falla** — `02_funciones.test.sql`. En el test, insertar un permiso de prueba `pruebas.ver` (asignable) y otro `pruebas.editar`, asignar ambos al rol `cajero` en `rol_permisos`. Casos:
  - cajero sin ajustes: `tiene_permiso('pruebas.ver')` = true; `tiene_permiso('usuarios.gestionar')` = false.
  - cajero con `revocar pruebas.ver`: false; `mis_permisos()` = `{pruebas.editar}`.
  - cajero con `conceder` de un tercer permiso `pruebas.extra` (no en su rol): true.
  - cajero con `activo = false`: `tiene_permiso('pruebas.editar')` = false y `mis_permisos()` = `{}`.
  - super admin: `tiene_permiso('cualquier.cosa')` = true; `mis_permisos()` contiene `usuarios.gestionar`.
  - anónimo: `tiene_permiso('pruebas.ver')` = false.
  - `listar_usuarios()` como cajero → `throws_ok(..., '42501')`; como super admin devuelve 2 filas con `invitacion_pendiente = true` para usuarios sin `last_sign_in_at`.
- [ ] **Step 2:** `npm run db:test` → Expected: FAIL (funciones inexistentes).
- [ ] **Step 3:** Implementar la migración.
- [ ] **Step 4:** `npm run db:reset && npm run db:test` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(db): funciones tiene_permiso, mis_permisos y listar_usuarios`.

---

### Task 3: Políticas RLS y protecciones

**Files:**
- Create: `supabase/migrations/20261205000003_rls_y_protecciones.sql`, `supabase/tests/03_rls.test.sql`

**Interfaces:**
- Consumes: `es_super_admin()` (Task 2).
- Produces: políticas según spec §7; triggers:
  - `proteger_ultimo_super_admin` (before update/delete en `perfiles`): error `debe existir al menos un super administrador activo` si la operación deja 0 super admins activos.
  - `proteger_campos_propios` (before update en `perfiles`): si `auth.uid() = old.id` y cambian `rol_id` o `activo` → error `no puedes cambiar tu propio rol o estado`.
  - `sin_ajustes_super_admin` (before insert/update en `usuario_permisos`): error `el super administrador no admite ajustes de permisos` si el usuario objetivo es super admin.
  - Al cambiar el rol de un usuario a `super_admin`, borrar sus filas de `usuario_permisos` (en el mismo trigger de `perfiles`, after update).

- [ ] **Step 1: Test que falla** — `03_rls.test.sql`, con un super admin `sa`, otro super admin `sa2` y dos cajeros `c1`, `c2`:
  - como `c1`: `select count(*) from perfiles` = 1 (solo el suyo); `update perfiles set nombre_completo='x' where id = c2` afecta 0 filas; `update perfiles set rol_id = 1 where id = c1` → error `no puedes cambiar tu propio rol o estado`; `insert into usuario_permisos` → error RLS `42501`; `select` de `usuario_permisos` ve solo las suyas.
  - como `c1`: `select count(*) from roles` = 2 y `insert into roles` → `42501`.
  - como anónimo: `select count(*) from perfiles` = 0.
  - como `sa`: ve 4 perfiles; puede cambiar el rol de `c2`; puede insertar `revocar` para `c1`; insertar ajuste para `sa2` → error `el super administrador no admite ajustes de permisos`.
  - como `sa` con `sa2` desactivado: `update perfiles set rol_id = 2 where id = sa` → error `debe existir al menos un super administrador activo`.
  - como `sa`: promover `c1` a super admin elimina sus `usuario_permisos`.
- [ ] **Step 2:** `npm run db:test` → Expected: FAIL.
- [ ] **Step 3:** Implementar políticas (`select/update` en `perfiles`: `id = auth.uid() or public.es_super_admin()` para select; `public.es_super_admin()` para update; `usuario_permisos`: select `usuario_id = auth.uid() or es_super_admin()`, insert/update/delete `es_super_admin()`; catálogos: select `to authenticated using (true)`, sin políticas de escritura) y triggers. `perfiles` sin política de insert/delete para clientes (lo hace la Edge Function con service role).
- [ ] **Step 4:** `npm run db:reset && npm run db:test` → Expected: PASS (los 3 archivos).
- [ ] **Step 5:** Commit `feat(db): políticas RLS y protecciones de super administrador`.

---

### Task 4: Edge Function `admin-usuarios` y plantillas de correo

**Files:**
- Create: `supabase/functions/admin-usuarios/manejar.ts`, `manejar.test.ts`, `index.ts`, `supabase/templates/invitacion.html`, `supabase/templates/recuperacion.html`
- Modify: `supabase/config.toml` (`[auth.email.template.invite]` y `[auth.email.template.recovery]` con `subject` en español y `content_path`), `package.json` (devDependency `deno`; script `"fn:test": "deno test supabase/functions"`)

**Interfaces:**
- Produces (contrato HTTP, `POST /functions/v1/admin-usuarios`, header `Authorization: Bearer <jwt del usuario>`):
  ```ts
  type Solicitud =
    | { accion: 'invitar'; correo: string; nombreCompleto: string; rolCodigo: 'super_admin' | 'cajero' }
    | { accion: 'reenviar_invitacion' | 'desactivar' | 'reactivar' | 'enviar_restablecimiento'; usuarioId: string };
  type Respuesta = { ok: true; usuarioId?: string } | { ok: false; error: CodigoError; mensaje: string };
  type CodigoError = 'no_autenticado' | 'prohibido' | 'datos_invalidos' | 'correo_existente' | 'no_encontrado' | 'ultimo_super_admin' | 'error_interno';
  ```
  Estados HTTP: 401 `no_autenticado`, 403 `prohibido`, 400 `datos_invalidos`, 409 `correo_existente`, 404 `no_encontrado`, 409 `ultimo_super_admin`, 500 `error_interno`. CORS: responde `OPTIONS` y agrega `Access-Control-Allow-Origin` / `-Headers: authorization, content-type, apikey, x-client-info`.
- `manejar(req: Request, deps: Dependencias): Promise<Response>` donde
  ```ts
  interface Dependencias {
    esSuperAdmin(jwt: string): Promise<boolean | null>; // null = jwt inválido (usa cliente con el jwt + rpc es_super_admin)
    admin: {                                            // cliente con service role
      invitar(correo: string, redirectTo: string): Promise<{ id: string } | { error: 'correo_existente' | 'error_interno' }>;
      crearPerfil(id: string, nombreCompleto: string, rolCodigo: string): Promise<boolean>;
      borrarUsuario(id: string): Promise<void>;
      obtenerCorreo(id: string): Promise<string | null>;
      fijarActivo(id: string, activo: boolean): Promise<'ok' | 'ultimo_super_admin' | 'no_encontrado'>; // update perfiles + ban_duration '876000h' / 'none'
      enviarRecuperacion(correo: string, redirectTo: string): Promise<void>;
    };
    urlApp: string; // env APP_URL; redirectTo = `${urlApp}/nueva-contrasena`
  }
  ```
  `index.ts` construye `Dependencias` con `createClient` (`npm:@supabase/supabase-js@2`) usando `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, y llama `Deno.serve(req => manejar(req, deps))`. `reenviar_invitacion` reutiliza `admin.invitar` con el correo obtenido.

- [ ] **Step 1: Tests que fallan** — `manejar.test.ts` con dependencias falsas (objetos con contadores):
  - sin header Authorization → 401 `no_autenticado`.
  - `esSuperAdmin` → false → 403 `prohibido` y ninguna llamada a `admin.*`.
  - `invitar` con correo `no-es-correo` o `nombreCompleto` vacío o `rolCodigo:'otro'` → 400 `datos_invalidos`.
  - `invitar` válido → 200 `{ ok: true, usuarioId }`, `admin.invitar` llamado con `redirectTo = 'https://app.test/nueva-contrasena'`, `crearPerfil` con los datos.
  - `admin.invitar` → `correo_existente` → 409 `correo_existente`, mensaje `Ya existe un usuario con ese correo`.
  - `crearPerfil` → false → `borrarUsuario` llamado con el id y 500 `error_interno`.
  - `desactivar` cuando `fijarActivo` → `ultimo_super_admin` → 409.
  - `enviar_restablecimiento` con id inexistente (`obtenerCorreo` → null) → 404.
  - `OPTIONS` → 204 con headers CORS.
- [ ] **Step 2:** `npm run fn:test` → Expected: FAIL (`manejar` no existe).
- [ ] **Step 3:** Implementar `manejar.ts` (sin imports de Deno ni de supabase: solo tipos y lógica), luego `index.ts`. Plantillas: asunto `Invitación a AquaCoop` y `Restablece tu contraseña de AquaCoop`, usando `{{ .ConfirmationURL }}`.
- [ ] **Step 4:** `npm run fn:test` → Expected: PASS. Luego prueba manual: `npx supabase functions serve admin-usuarios --env-file supabase/functions/.env.local` (con `APP_URL=http://localhost:4200`; agregar `supabase/functions/.env.local` a `.gitignore`) e invocar con `curl` usando el JWT de un super admin creado localmente → Expected: 200 y correo visible en Mailpit.
- [ ] **Step 5:** Commit `feat(fn): edge function admin-usuarios y plantillas de correo`.

---

### Task 5: Documentación de instalación y despliegue del backend

**Files:**
- Modify: `README.md`

**Interfaces:** ninguna nueva.

- [ ] **Step 1:** Escribir en `README.md` (en español), secciones:
  1. **Desarrollo local:** requisitos (Node, Docker), `npm install`, `npm run db:start`, `npm run db:reset`, crear super admin semilla local (SQL de ejemplo en `supabase/seed.sql` comentado o comando `supabase` + `insert into perfiles`), `npx supabase functions serve admin-usuarios --env-file supabase/functions/.env.local`, bandeja de correos local (URL de Mailpit).
  2. **Pruebas:** `npm run db:test`, `npm run fn:test`.
  3. **Proyecto hospedado:** `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`, `npx supabase functions deploy admin-usuarios`, `npx supabase secrets set APP_URL=<url de producción>`.
  4. **Auth en el panel:** desactivar registro público, `Site URL` y `Redirect URLs` (`<url>/nueva-contrasena`), largo mínimo de contraseña 8, plantillas de invitación y recuperación (copiar desde `supabase/templates/`).
  5. **SMTP propio (obligatorio en producción):** dónde se configura (Authentication → Emails → SMTP Settings), datos necesarios (host, puerto, usuario, contraseña, remitente) y aviso del límite del correo incluido.
  6. **Primer super administrador en producción:** invitar el correo desde Authentication → Users → "Invite user", luego `insert into public.perfiles (id, nombre_completo, rol_id) values ('<uuid>', '<nombre>', 1);` en el SQL editor.
- [ ] **Step 2:** Verificar: seguir la sección 1 desde cero (`npx supabase stop --no-backup && npm run db:start && npm run db:reset`), crear el super admin semilla y pedir una sesión con `curl` a `POST /auth/v1/token?grant_type=password` (header `apikey` con la publishable key local). Expected: 200 con `access_token`.
- [ ] **Step 3:** Commit `docs: guía de instalación local y despliegue en supabase`.

> El despliegue al proyecto hospedado (sección 3–6) lo ejecuta el usuario con sus credenciales; el implementador no hace `link`/`push`/`deploy` sin confirmación explícita.
