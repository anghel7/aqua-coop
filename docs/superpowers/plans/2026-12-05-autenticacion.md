# Autenticación, roles y permisos — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Login por correo, invitación de cajeros, roles con permisos ajustables por usuario y gestión de usuarios para el super administrador, con la seguridad aplicada en Postgres (RLS).

**Architecture:** Supabase (Postgres + Auth + Edge Functions) es la fuente de verdad: tablas de roles/permisos/ajustes, función `tiene_permiso()` usada por RLS, y una Edge Function para operaciones de Auth admin. Angular 22 (standalone, signals, zoneless) consume la sesión y los permisos efectivos vía `supabase-js`, y los usa solo para mostrar/ocultar rutas y elementos.

**Tech Stack:** Angular 22, Angular Material, `@supabase/supabase-js` v2, Supabase CLI + Docker (stack local), pgTAP (`supabase test db`), Deno (vía paquete npm `deno`) para Edge Functions, Vitest (`ng test`).

**Spec:** `docs/superpowers/specs/2026-12-05-autenticacion-design.md`

## Global Constraints

- Angular: standalone sin `standalone: true`; sin `changeDetection` explícito; `input()/output()/model()`; `inject()`; `@Service()` para singletons; control flow nativo; sin `ngClass`/`ngStyle`/`CommonModule`; rutas lazy (`loadChildren`/`loadComponent`). Ver `CLAUDE.md`.
- Formularios con Signal Forms (`@angular/forms/signals`); modelos sin `null`/`undefined` (usar `''`, `0`, `[]`).
- UI con Angular Material siguiendo el skill `aquacoop-ui`; todo texto de interfaz en español.
- Accesibilidad: AXE sin errores, WCAG AA (foco al primer error, `aria-describedby`, contraste, foco visible).
- La clave secreta / `service_role` **solo** existe en Edge Functions (variable de entorno del runtime). Nunca en `src/`.
- RLS activado en todas las tablas de `public`. Funciones `SECURITY DEFINER` con `set search_path = ''` y nombres calificados.
- Códigos de rol: `super_admin`, `cajero`. Nombres: `Super administrador`, `Administrador (Cajero)`.
- Formato de permisos: `modulo.accion`. Catálogo inicial: `usuarios.gestionar` (`asignable = false`).
- Contraseña mínima: 8 caracteres (Supabase Auth `minimum_password_length = 8` y validación en formulario).
- Mensaje de recuperación siempre neutro: `Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.`
- Los usuarios no se borran: se desactivan (`perfiles.activo = false` + ban en Auth).
- Commits: mensajes en español con prefijo convencional, terminando en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Enlace de invitación/recuperación vencido o ya usado** → `/nueva-contrasena` muestra "El enlace venció o ya fue usado" con enlace a `/recuperar-contrasena`, no un formulario que falla al enviar. (Test en Task 9.)
2. **Usuario desactivado con sesión abierta** → en la siguiente recarga de permisos (foco de pestaña / refresh de token) la app detecta `perfil.activo = false`, cierra sesión y muestra "Tu cuenta fue desactivada". (Test en Task 7.)
3. **Permiso revocado mientras el cajero tiene la pantalla abierta** → la escritura falla por RLS (código Postgres `42501`) y se muestra "No tienes permiso para realizar esta acción", no un error genérico. (Test en Task 7, `traducirErrorDatos`.)
4. **Invitar un correo ya registrado** → la Edge Function responde 409 y la UI muestra "Ya existe un usuario con ese correo". (Tests en Task 4 y Task 10.)
5. **Recargar la página en una ruta protegida profunda** (p. ej. `/usuarios`) → no hay redirección a `/login`; el inicializador espera la sesión. Y si no hay sesión, tras el login se vuelve a la URL original (`?volver=/usuarios`). (Tests en Task 8.)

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
src/
  environments/environment.ts, environment.development.ts   (Task 5)
  app/
    core/supabase/supabase.client.ts (+ .spec.ts)            (Task 5)
    core/auth/auth.models.ts                                 (Task 5)
    core/auth/auth-errores.ts (+ .spec.ts)                   (Task 7)
    core/auth/auth.service.ts (+ .spec.ts)                   (Task 7)
    core/auth/permisos.service.ts (+ .spec.ts)               (Task 6)
    shared/directives/si-permiso.directive.ts (+ .spec.ts)   (Task 6)
    core/auth/auth.guards.ts (+ .spec.ts)                    (Task 8)
    core/layout/shell.ts                                     (Task 8)
    features/inicio/inicio.ts                                (Task 8)
    features/no-encontrado/no-encontrado.ts                  (Task 8)
    features/auth/{auth.routes.ts, login/, recuperar-contrasena/, nueva-contrasena/}  (Task 9)
    features/usuarios/{usuarios.routes.ts, usuarios.service.ts, lista-usuarios/, formulario-usuario/, permisos-usuario/}  (Task 10)
    app.routes.ts, app.config.ts      (Task 5, 8)
README.md                             (Task 11)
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

### Task 5: Base Angular: dependencias, entornos y cliente Supabase

**Files:**
- Create: `src/environments/environment.ts`, `src/environments/environment.development.ts` (vía `ng g environments`), `src/app/core/supabase/supabase.client.ts`, `supabase.client.spec.ts`, `src/app/core/auth/auth.models.ts`
- Modify: `package.json` (`@supabase/supabase-js`, `@angular/material` vía `ng add @angular/material` — tema según `aquacoop-ui`), `src/app/app.config.ts`

**Interfaces:**
- Produces:
  ```ts
  // environment*.ts
  export const environment = { supabaseUrl: string, supabasePublishableKey: string, appUrl: string };
  // supabase.client.ts
  export const SUPABASE_CLIENT: InjectionToken<SupabaseClient>;
  export function provideSupabase(): Provider; // useFactory: createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  // auth.models.ts
  export type CodigoRol = 'super_admin' | 'cajero';
  export type CodigoPermiso = string;
  export interface Perfil { id: string; nombreCompleto: string; rol: CodigoRol; activo: boolean; }
  export type ResultadoAuth = { ok: true } | { ok: false; mensaje: string };
  ```
  `environment.development.ts` usa la URL y publishable key locales de `supabase start` (son públicas, valores fijos del stack local); `environment.ts` deja placeholders `'https://TU-PROYECTO.supabase.co'` / `'TU-PUBLISHABLE-KEY'` que se completan en Task 11.
- [ ] **Step 1: Test que falla** — `supabase.client.spec.ts`: con `TestBed.configureTestingModule({ providers: [provideSupabase()] })`, `TestBed.inject(SUPABASE_CLIENT)` es una instancia con `auth.getSession` definido, y dos `inject` devuelven la misma instancia.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL (módulo no existe).
- [ ] **Step 3:** Implementar; agregar `provideSupabase()` a `app.config.ts`.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS y build sin errores.
- [ ] **Step 5:** Commit `feat(core): cliente supabase, entornos y angular material`.

---

### Task 6: PermisosService y directiva `siPermiso`

**Files:**
- Create: `src/app/core/auth/permisos.service.ts`, `permisos.service.spec.ts`, `src/app/shared/directives/si-permiso.directive.ts`, `si-permiso.directive.spec.ts`

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`.
- Produces:
  ```ts
  // permisos.service.ts (@Service())
  readonly permisos: Signal<ReadonlySet<CodigoPermiso>>;
  puede(codigo: CodigoPermiso): boolean;
  puedeTodos(codigos: readonly CodigoPermiso[]): boolean;
  cargar(): Promise<void>;   // rpc('mis_permisos'); en error deja el set vacío
  limpiar(): void;
  // si-permiso.directive.ts — directiva estructural, selector '[siPermiso]'
  siPermiso = input.required<CodigoPermiso | readonly CodigoPermiso[]>();  // uso: *siPermiso="'usuarios.gestionar'"
  ```
  La directiva crea/destruye la vista con un `effect` que lee `permisos()`.
- [ ] **Step 1: Tests que fallan:**
  - `cargar()` con rpc → `['usuarios.gestionar']` ⇒ `puede('usuarios.gestionar')` true, `puede('cobros.registrar')` false.
  - `cargar()` con rpc en error ⇒ `permisos().size === 0`.
  - `puedeTodos(['a','b'])` con `{a}` ⇒ false.
  - `limpiar()` ⇒ set vacío.
  - Directiva: host de prueba con `<p *siPermiso="'a'">visible</p>`; con permisos `{a}` el texto está en el DOM; tras `limpiar()` + `fixture.detectChanges()` desaparece.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): servicio de permisos y directiva siPermiso`.

---

### Task 7: AuthService, errores y arranque

**Files:**
- Create: `src/app/core/auth/auth-errores.ts`, `auth-errores.spec.ts`, `auth.service.ts`, `auth.service.spec.ts`
- Modify: `src/app/app.config.ts` (`provideAppInitializer(() => inject(AuthService).inicializar())`)

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`, modelos (Task 5); `PermisosService.cargar()/limpiar()` (Task 6).
- Produces:
  ```ts
  // auth-errores.ts
  export function traducirErrorAuth(e: { code?: string; message: string; status?: number }): string;
  export function traducirErrorDatos(e: { code?: string; message: string }): string;
  // auth.service.ts  (@Service())
  readonly sesion: Signal<Session | null>;
  readonly perfil: Signal<Perfil | null>;
  readonly autenticado: Signal<boolean>;        // computed: sesion !== null && perfil?.activo === true
  readonly modoRecuperacion: Signal<boolean>;   // true tras evento PASSWORD_RECOVERY o invitación (SIGNED_IN desde enlace)
  readonly avisoSalida: Signal<string>;         // '' o motivo del cierre forzado
  inicializar(): Promise<void>;
  iniciarSesion(correo: string, contrasena: string): Promise<ResultadoAuth>;
  cerrarSesion(motivo?: string): Promise<void>;
  solicitarRecuperacion(correo: string): Promise<ResultadoAuth>;   // siempre { ok: true } salvo error de red/rate-limit
  cambiarContrasena(nueva: string): Promise<ResultadoAuth>;
  refrescar(): Promise<void>;  // recarga perfil + permisos; si perfil inactivo → cerrarSesion('Tu cuenta fue desactivada')
  ```
  `inicializar()`: `getSession()`, si hay sesión carga perfil (`from('perfiles').select('id, nombre_completo, activo, roles(codigo)').eq('id', uid).single()`) y `PermisosService.cargar()`; se suscribe a `onAuthStateChange` (`SIGNED_IN`/`TOKEN_REFRESHED` → `refrescar()`, `SIGNED_OUT` → limpiar, `PASSWORD_RECOVERY` → `modoRecuperacion = true`); registra `visibilitychange` → `refrescar()` si visible y autenticado.
- [ ] **Step 1: Tests que fallan** — `auth-errores.spec.ts`:
  - `invalid_credentials` → `Correo o contraseña incorrectos`.
  - `user_banned` → `Tu cuenta está desactivada. Contacta al administrador.`
  - `over_request_rate_limit` / `over_email_send_rate_limit` → `Demasiados intentos. Espera unos minutos e inténtalo de nuevo.`
  - `weak_password` → `La contraseña debe tener al menos 8 caracteres.`
  - `same_password` → `La nueva contraseña debe ser distinta de la anterior.`
  - código desconocido → `Ocurrió un error inesperado. Inténtalo de nuevo.`
  - `traducirErrorDatos({ code: '42501', ... })` → `No tienes permiso para realizar esta acción.`
  `auth.service.spec.ts` con un `SUPABASE_CLIENT` falso (mock de `auth.*`, `from().select().eq().single()`) y `PermisosService` falso:
  - `inicializar()` sin sesión → `autenticado()` false, `cargar` no llamado.
  - `inicializar()` con sesión y perfil activo → `autenticado()` true, `perfil().rol === 'cajero'`, `cargar` llamado una vez.
  - `iniciarSesion` con error `invalid_credentials` → `{ ok: false, mensaje: 'Correo o contraseña incorrectos' }`.
  - `refrescar()` con perfil `activo: false` → `signOut` llamado, `avisoSalida()` = `Tu cuenta fue desactivada`, `limpiar` llamado. *(Review Focus 2)*
  - `solicitarRecuperacion('noexiste@x.com')` cuando Supabase no devuelve error → `{ ok: true }`.
  - emitir `PASSWORD_RECOVERY` en el callback de `onAuthStateChange` → `modoRecuperacion()` true.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar ambos archivos y el inicializador.
- [ ] **Step 4:** `npm test -- --watch=false` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): servicio de autenticación y traducción de errores`.

---

### Task 8: Guards, rutas y layout

**Files:**
- Create: `src/app/core/auth/auth.guards.ts`, `auth.guards.spec.ts`, `src/app/core/layout/shell.ts`, `src/app/features/inicio/inicio.ts`, `src/app/features/no-encontrado/no-encontrado.ts`
- Modify: `src/app/app.routes.ts`

**Interfaces:**
- Consumes: `AuthService.autenticado`, `AuthService.cerrarSesion`, `AuthService.perfil`, `PermisosService.puedeTodos`, directiva `siPermiso`.
- Produces:
  ```ts
  export const autenticadoGuard: CanMatchFn; // false → UrlTree '/login?volver=<url intentada>'
  export const invitadoGuard: CanMatchFn;    // autenticado → UrlTree '/inicio'
  export const permisoGuard: CanMatchFn;     // lee route.data['permisos'] as CodigoPermiso[]; falta alguno → UrlTree '/inicio'
  ```
  Rutas (spec §9): `''` → `inicio`; `login`, `recuperar-contrasena` con `invitadoGuard` y `loadChildren` de `features/auth/auth.routes`; `nueva-contrasena` sin guard (mismo archivo de rutas, Task 9); Shell (`loadComponent`) con `canMatch: [autenticadoGuard]` y children `inicio` (`loadComponent`) y `usuarios` (`canMatch: [permisoGuard]`, `data: { permisos: ['usuarios.gestionar'] }`, `loadChildren`); `'**'` → `NoEncontrado`. Hasta que exista Task 9/10, apuntar `loadChildren` a archivos de rutas con `export const routes: Routes = []`.
  Shell: `mat-toolbar` con nombre del usuario y botón "Cerrar sesión"; `mat-sidenav` con enlaces filtrados por `*siPermiso` (`Inicio`; `Usuarios` → `usuarios.gestionar`); `<router-outlet />` dentro de `<main id="contenido">`; enlace "Saltar al contenido" como primer elemento enfocable.
- [ ] **Step 1: Tests que fallan** (`TestBed.runInInjectionContext` con servicios falsos y `Router`):
  - `autenticadoGuard` sin sesión, segmentos `['usuarios']` → `UrlTree` serializado `/login?volver=%2Fusuarios`. *(Review Focus 5)*
  - `autenticadoGuard` autenticado → `true`.
  - `invitadoGuard` autenticado → `/inicio`.
  - `permisoGuard` con `data.permisos = ['usuarios.gestionar']` y permisos vacíos → `/inicio`; con el permiso → `true`.
  - Router test (`RouterTestingHarness`, inicializador simulado con sesión válida): `navigateByUrl('/usuarios')` termina en `/usuarios`, no en `/login`. *(Review Focus 5)*
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar guards, rutas, Shell, Inicio (título "Bienvenido, {nombre}") y NoEncontrado.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): guards, rutas protegidas y layout principal`.

---

### Task 9: Pantallas de login, recuperación y nueva contraseña

**Files:**
- Create: `src/app/features/auth/auth.routes.ts`, `login/login.ts` (+ `.spec.ts`), `recuperar-contrasena/recuperar-contrasena.ts` (+ `.spec.ts`), `nueva-contrasena/nueva-contrasena.ts` (+ `.spec.ts`) — templates y estilos en archivos separados si superan ~40 líneas.

**Interfaces:**
- Consumes: `AuthService.iniciarSesion/solicitarRecuperacion/cambiarContrasena/modoRecuperacion/sesion/avisoSalida`, `Router`, query param `volver`.
- Produces: rutas `login`, `recuperar-contrasena`, `nueva-contrasena`. (Las dos primeras quedan bajo `invitadoGuard` desde `app.routes.ts`; `nueva-contrasena` no.)
- Comportamiento:
  - **Login:** campos `correo` (required, email) y `contrasena` (required); botón "Ingresar" deshabilitado y con `mat-progress-spinner` mientras envía; error en región `role="alert"`; si `avisoSalida()` no vacío, se muestra arriba; éxito → navega a `volver` (solo si empieza con `/` y no con `//`) o `/inicio`; enlace "¿Olvidaste tu contraseña?".
  - **Recuperar:** campo `correo`; tras enviar muestra siempre el mensaje neutro de Global Constraints.
  - **Nueva contraseña:** si no hay `sesion()` ni `modoRecuperacion()` → muestra `El enlace venció o ya fue usado.` + enlace a `/recuperar-contrasena` en lugar del formulario; si hay, campos `contrasena` (minLength 8) y `confirmacion` (debe coincidir: `Las contraseñas no coinciden`); éxito → `/inicio`. Si la URL trae `error_code=otp_expired` en el hash, también muestra el mensaje de enlace vencido.
  - Accesibilidad: `<h1>` por pantalla, `mat-label` en cada campo, errores con `mat-error` vinculados, foco al primer campo inválido al enviar, foco al mensaje de error de servidor.
- [ ] **Step 1: Tests que fallan:**
  - Login: enviar vacío no llama `iniciarSesion` y muestra `El correo es obligatorio`; credenciales válidas llama `iniciarSesion('a@b.com','12345678')` y navega a `/usuarios` cuando `volver=/usuarios`; `volver=//malicioso.com` navega a `/inicio`; respuesta `{ok:false, mensaje:'Correo o contraseña incorrectos'}` muestra el texto en `[role=alert]`; doble clic en "Ingresar" llama `iniciarSesion` una sola vez.
  - Recuperar: tras enviar muestra el mensaje neutro exacto.
  - Nueva contraseña: sin sesión ni modo recuperación muestra `El enlace venció o ya fue usado.` *(Review Focus 1)*; con sesión, contraseñas distintas muestra `Las contraseñas no coinciden` y no llama `cambiarContrasena`; con `abc` muestra `Mínimo 8 caracteres`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar con Signal Forms (`form`, `FormField`, `submit`, `required`, `email`, `minLength`, `validate`).
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual con `npm start` + `npm run db:start`: login con el super admin semilla local, recuperar contraseña y abrir el enlace desde Mailpit → Expected: define contraseña y entra a `/inicio`.
- [ ] **Step 5:** Commit `feat(auth): pantallas de login, recuperación y nueva contraseña`.

---

### Task 10: Gestión de usuarios (super administrador)

**Files:**
- Create: `src/app/features/usuarios/usuarios.routes.ts`, `usuarios.service.ts` (+ `.spec.ts`), `usuarios.models.ts`, `lista-usuarios/lista-usuarios.ts` (+ `.spec.ts`), `formulario-usuario/formulario-usuario.ts` (+ `.spec.ts`), `permisos-usuario/permisos-usuario.ts` (+ `.spec.ts`)

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`, `traducirErrorDatos`, contrato HTTP de Task 4 (`supabase.functions.invoke('admin-usuarios', { body })`), `listar_usuarios()` (Task 2).
- Produces:
  ```ts
  // usuarios.models.ts
  export interface UsuarioListado { id: string; nombreCompleto: string; correo: string; rol: CodigoRol; activo: boolean; invitacionPendiente: boolean; ultimoIngreso: string; } // '' si nunca
  export interface NuevoUsuario { correo: string; nombreCompleto: string; rol: CodigoRol; }
  export interface PermisoDeUsuario { permisoId: number; codigo: string; descripcion: string; modulo: string; delRol: boolean; ajuste: 'conceder' | 'revocar' | 'ninguno'; efectivo: boolean; }
  export type Resultado<T = void> = { ok: true; valor: T } | { ok: false; mensaje: string };
  // usuarios.service.ts (@Service())
  listar(): Promise<Resultado<UsuarioListado[]>>;
  invitar(datos: NuevoUsuario): Promise<Resultado<string>>;
  actualizar(id: string, cambios: { nombreCompleto: string; rol: CodigoRol }): Promise<Resultado>;
  desactivar(id: string): Promise<Resultado>;  reactivar(id: string): Promise<Resultado>;
  reenviarInvitacion(id: string): Promise<Resultado>;  enviarRestablecimiento(id: string): Promise<Resultado>;
  permisosDe(id: string): Promise<Resultado<PermisoDeUsuario[]>>;   // solo permisos con asignable = true
  ajustarPermiso(usuarioId: string, permisoId: number, ajuste: 'conceder' | 'revocar' | 'ninguno'): Promise<Resultado>; // 'ninguno' = delete
  ```
  Rutas: `''` → `ListaUsuarios`, `nuevo` → `FormularioUsuario`, `:id/editar` → `FormularioUsuario`, `:id/permisos` → `PermisosUsuario`.
- Comportamiento:
  - **Lista:** `mat-table` con Nombre, Correo, Rol, Estado (`Activo` / `Inactivo` / `Invitación pendiente` como chip con texto, no solo color) y menú de acciones: Editar, Permisos (oculto para super admin), Reenviar invitación (solo pendientes), Enviar restablecimiento, Desactivar/Reactivar (con `MatDialog` de confirmación). Resultado de cada acción en `MatSnackBar` (con `politeness: 'polite'`).
  - **Formulario:** crear = nombre (required), correo (required, email), rol (`mat-select`); editar = nombre y rol (correo de solo lectura). Mensaje de éxito al invitar: `Invitación enviada a {correo}`.
  - **Permisos:** lista agrupada por `modulo`; cada permiso con un `mat-button-toggle-group` de tres opciones: `Según rol`, `Conceder`, `Revocar`, y el estado efectivo (`Tiene el permiso` / `No tiene el permiso`). Si no hay permisos asignables, muestra `No hay permisos ajustables todavía. Se agregarán con cada módulo.`
- [ ] **Step 1: Tests que fallan:**
  - Service: `invitar` cuando `functions.invoke` devuelve error con body `{ error: 'correo_existente', mensaje: 'Ya existe un usuario con ese correo' }` → `{ ok: false, mensaje: 'Ya existe un usuario con ese correo' }`. *(Review Focus 4)*
  - Service: `ajustarPermiso(u, 3, 'ninguno')` llama `delete` con `usuario_id = u` y `permiso_id = 3`; `'revocar'` llama `upsert` con `{ usuario_id: u, permiso_id: 3, tipo: 'revocar' }`.
  - Service: error de Postgres `42501` en `actualizar` → mensaje `No tienes permiso para realizar esta acción.` *(Review Focus 3)*
  - Service: `permisosDe` calcula `efectivo`: `delRol=true, ajuste='revocar'` ⇒ false; `delRol=false, ajuste='conceder'` ⇒ true.
  - Lista: un usuario con `invitacionPendiente` muestra `Invitación pendiente` y la acción `Reenviar invitación`; un super admin no muestra la acción `Permisos`.
  - Formulario: enviar con correo inválido no llama `invitar`; invitación exitosa navega a `/usuarios` y muestra `Invitación enviada a a@b.com`.
  - Permisos: sin permisos asignables muestra el texto vacío exacto; cambiar un toggle a `Revocar` llama `ajustarPermiso(id, permisoId, 'revocar')`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual local (con `supabase functions serve` activo): invitar un cajero, abrir la invitación en Mailpit, definir contraseña, entrar como cajero y confirmar que no ve "Usuarios" ni puede abrir `/usuarios`; desactivarlo como super admin y confirmar que al volver a la pestaña del cajero se cierra su sesión con `Tu cuenta fue desactivada`.
- [ ] **Step 5:** Commit `feat(usuarios): gestión de usuarios, invitaciones y ajustes de permisos`.

---

### Task 11: Documentación de instalación y despliegue

**Files:**
- Modify: `README.md`, `src/environments/environment.ts` (valores reales del proyecto hospedado los completa el usuario)

**Interfaces:** ninguna nueva.

- [ ] **Step 1:** Escribir en `README.md` (en español), secciones:
  1. **Desarrollo local:** requisitos (Node, Docker), `npm install`, `npm run db:start`, `npm run db:reset`, crear super admin semilla local (SQL de ejemplo en `supabase/seed.sql` comentado o comando `supabase` + `insert into perfiles`), `npx supabase functions serve admin-usuarios --env-file supabase/functions/.env.local`, `npm start`, bandeja de correos local (URL de Mailpit).
  2. **Pruebas:** `npm test`, `npm run db:test`, `npm run fn:test`.
  3. **Proyecto hospedado:** `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`, `npx supabase functions deploy admin-usuarios`, `npx supabase secrets set APP_URL=<url de producción>`; completar `environment.ts` con URL y publishable key (Project Settings → API).
  4. **Auth en el panel:** desactivar registro público, `Site URL` y `Redirect URLs` (`<url>/nueva-contrasena`), largo mínimo de contraseña 8, plantillas de invitación y recuperación (copiar desde `supabase/templates/`).
  5. **SMTP propio (obligatorio en producción):** dónde se configura (Authentication → Emails → SMTP Settings), datos necesarios (host, puerto, usuario, contraseña, remitente) y aviso del límite del correo incluido.
  6. **Primer super administrador en producción:** invitar el correo desde Authentication → Users → "Invite user", luego `insert into public.perfiles (id, nombre_completo, rol_id) values ('<uuid>', '<nombre>', 1);` en el SQL editor.
- [ ] **Step 2:** Verificar: seguir la sección 1 desde cero (`npx supabase stop --no-backup && npm run db:start && npm run db:reset`) y confirmar que se puede iniciar sesión con el super admin semilla. Expected: login exitoso en `http://localhost:4200`.
- [ ] **Step 3:** Commit `docs: guía de instalación local y despliegue en supabase`.

> El despliegue al proyecto hospedado (sección 3–6) lo ejecuta el usuario con sus credenciales; el implementador no hace `link`/`push`/`deploy` sin confirmación explícita.
