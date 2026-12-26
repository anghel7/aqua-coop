# Autenticación (frontend: Angular) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantallas de login, recuperación y nueva contraseña, rutas protegidas, layout interno y gestión de usuarios para el super administrador.

**Architecture:** Angular 22 (standalone, signals, zoneless) consume la sesión y los permisos efectivos vía `supabase-js`, y los usa solo para mostrar/ocultar rutas y elementos. La seguridad real la aplica el backend con RLS.

**Tech Stack:** Angular 22, DaisyUI 5 + Tailwind CSS 4, Angular Aria + Angular CDK, `@supabase/supabase-js` v2, Vitest (`ng test`).

**Spec:** `docs/superpowers/specs/2026-12-05-auth-design.md`

**Plan relacionado:** `docs/superpowers/plans/2026-12-05-auth-backend.md`. Las pruebas automáticas usan un Supabase simulado y no requieren el backend; las pruebas manuales (Task 8 a 11) requieren ese plan terminado y el stack local encendido.

## Global Constraints

- **Idioma:** archivos, carpetas, clases, variables, tipos, ids, pruebas y commits en inglés. En español solo lo que ve el usuario: textos, mensajes, `aria-label` y títulos. Las direcciones van en inglés (`/login`, `/home`, `/settings`, `/settings/users`, `/password-recovery`, `/new-password`).
- **Los archivos marcados "Complete" ya existen:** completarlos, no crear duplicados. Conservar los nombres y tipos ya definidos en `src/app`.
- Angular: standalone sin `standalone: true`; sin `changeDetection` explícito; `input()/output()/model()`; `inject()`; `@Service()` para singletons; control flow nativo; sin `ngClass`/`ngStyle`/`CommonModule`; rutas lazy. Ver `CLAUDE.md`.
- Formularios con Signal Forms (`@angular/forms/signals`); modelos sin `null`/`undefined` (usar `''`, `0`, `[]`).
- UI con **DaisyUI** (requerimiento del cliente); **no instalar Angular Material**.
  - DaisyUI y Tailwind definen la apariencia; el comportamiento interactivo (menús, diálogos, foco) lo dan elementos nativos, Angular Aria y Angular CDK. No usar los mecanismos de apertura de DaisyUI (`dropdown`, `modal-toggle`, `drawer-toggle`).
  - Reutilizar primero componentes DaisyUI, luego utilidades Tailwind; CSS propio solo si ninguno alcanza. Colores siempre desde los tokens del tema (`primary`, `base-100`, `error`…), nunca valores fijos.
  - `src/styles.css` carga solo los componentes DaisyUI listados en `include`: agregar ahí cada componente nuevo, o sus clases no tendrán estilo.
  - Si el skill `aquacoop-ui` contradice estas reglas (menciona Angular Material), prevalecen estas reglas.
- **Estilo de las pantallas internas** (mockups del cliente): fondo `base-200`, contenido en `card bg-base-100`, encabezado con `PageHeader` y formularios en una sola tarjeta con secciones, etiqueta sobre el campo, `*` en los obligatorios y "Cancelar" / acción principal al final. El estado siempre lleva texto, nunca solo color.
- Accesibilidad: AXE sin errores, WCAG AA (foco al primer error, `aria-describedby`, contraste, foco visible).
- La clave secreta / `service_role` nunca aparece en `src/`; solo se usan la URL y la publishable key.
- Roles: `super_admin` (`Super administrador`), `cashier` (`Administrador (Cajero)`), `meter_reader` (`Lector de medidores`). Permisos: `module.action`; inicial: `users.manage`.
- Contraseña mínima: 8 caracteres, validada en el formulario.
- Mensaje de recuperación siempre neutro: `Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.`
- Los usuarios no se borran: se desactivan.
- En Windows, ejecutar las pruebas desde `C:\` con mayúscula; desde `c:\` fallan. Al terminar cada tarea pasan **todas** las pruebas, no solo las nuevas.
- Commits en inglés con prefijo convencional, más la línea de coautoría que corresponda a quien implemente.

## Contrato con el backend

Definido en el plan de backend; aquí solo se consume.

| Pieza | Se usa en |
|---|---|
| `my_permissions()` | Task 2 |
| Tabla `profiles` con `roles(code)`; `mark_password_set()` | Task 3 |
| Enlaces de correo hacia `/new-password` | Task 8 |
| `list_users()`, `profiles`, `roles`, Edge Function `admin-users` | Task 9 |
| `permissions`, `role_permissions`, `user_permissions` | Task 10 |

**Rechazos de RLS:** un `insert` no permitido falla con `42501`, pero un `update` o `delete` **no da error: afecta 0 filas**. Toda edición o borrado agrega `.select()` y trata 0 filas como falta de permiso.

## Review Focus

1. **Enlace vencido o ya usado** → `/new-password` muestra `El enlace venció o ya fue usado.` con enlace a `/password-recovery`. (Task 8)
2. **Usuario desactivado con sesión abierta** → al volver a la pestaña o renovarse el token, se cierra la sesión, sale de la pantalla interna y el login muestra `Tu cuenta fue desactivada`. (Task 3 y 5)
3. **Permiso revocado con la pantalla abierta** → la escritura muestra `No tienes permiso para realizar esta acción.`, nunca un éxito falso. (Task 3, 9 y 10)
4. **Invitar un correo ya registrado** → muestra `Ya existe un usuario con ese correo`. (Task 9)
5. **Recargar una ruta interna** (p. ej. `/settings/users`) → no redirige a `/login` si hay sesión; si no la hay, tras el login vuelve a la dirección original. (Task 5 y 8)
6. **Invitado que no creó su contraseña** → cualquier ruta interna lo lleva a `/new-password`. (Task 5)
7. **Falla de red** → la portada abre siempre, el login aparece en 5 segundos como máximo y los permisos ya cargados se conservan. (Task 2, 3 y 5)
8. **Computadora desatendida** → la sesión se cierra tras 30 minutos sin uso, también si la pestaña estuvo cerrada o el equipo suspendido. (Task 7)

---

## Estructura de archivos

`+` nuevo · `~` ya existe, se completa o modifica. Cada archivo con lógica lleva su `.spec.ts`.

```
src/
  environments/
    + environment.ts, environment.development.ts          (Task 1)
  ~ index.html                                            (Task 5)
  ~ styles.css                                            (Task 4 a 10)
  app/
    ~ app.config.ts                                       (Task 1, Task 3, Task 5)
    + app-title.strategy.ts                               (Task 5)
    ~ app.routes.ts, app.spec.ts                          (Task 5, Task 6)
    core/
      supabase/+ supabase.client.ts                       (Task 1)
      auth/~ auth.models.ts                               (Task 1)
      auth/~ permissions.service.ts                       (Task 2)
      auth/~ auth-errors.ts, auth.service.ts              (Task 3)
      auth/~ auth.guards.ts                               (Task 5)
      auth/+ idle.service.ts                              (Task 7)
      auth/session-timeout-dialog/+ session-timeout-dialog.ts   (Task 7)
      layout/~ shell.ts                                   (Task 5 a 7)
      layout/nav-menu/+ nav-menu.ts                       (Task 6)
      layout/account-menu/+ account-menu.ts               (Task 6)
    shared/
      directives/~ has-permission.directive.ts            (Task 2)
      components/notifications/+ notifications.service.ts, notifications.ts   (Task 4)
      components/confirm-dialog/+ confirm-dialog.ts       (Task 4)
      components/user-avatar/+ user-avatar.ts             (Task 6)
      components/page-header/+ page-header.ts             (Task 6)
    features/
      dashboard/+ dashboard.ts                            (Task 5, Task 6)
      settings/+ settings.ts                              (Task 6)
      not-found/~ not-found.ts                            (Task 5)
      home/~ home.html                                    (Task 8)
      auth/~ auth.routes.ts                               (Task 5)
      auth/~ login/, password-recovery/, new-password/    (Task 8)
      users/~ users.routes.ts, users.models.ts, users.service.ts   (Task 9, Task 10)
      users/~ user-list/, user-form/                      (Task 9)
      users/+ user-actions/                               (Task 9)
      users/~ user-permissions/                           (Task 10)
~ README.md                                               (Task 11)
```

---

### Task 1: Dependencias, entornos y cliente Supabase

**Files:**
- Create: `src/environments/environment.ts`, `src/environments/environment.development.ts` (vía `ng g environments`), `src/app/core/supabase/supabase.client.ts`, `supabase.client.spec.ts`
- Modify: `package.json` (`@supabase/supabase-js`), `src/app/app.config.ts`, `src/app/core/auth/auth.models.ts`

**Interfaces:**
- Produces:
  ```ts
  // environment*.ts
  export const environment = { supabaseUrl: string, supabasePublishableKey: string, appUrl: string };
  // supabase.client.ts
  export const SUPABASE_CLIENT: InjectionToken<SupabaseClient>;
  export function provideSupabase(): Provider; // createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  // auth.models.ts — cambios sobre lo existente
  export type RoleCode = 'super_admin' | 'cashier' | 'meter_reader';   // antes: 'cajero'
  export type StaffRoleCode = Exclude<RoleCode, 'super_admin'>;        // los que se pueden asignar
  export const ROLE_LABELS: Readonly<Record<RoleCode, string>>;        // nombres en español
  export interface UserProfile { id: string; fullName: string; role: RoleCode; active: boolean; passwordSet: boolean; }
  ```
  `PermissionCode` y `AuthResult` quedan como están. `environment.development.ts` usa la URL y publishable key locales de `supabase start` (son públicas); `environment.ts` deja `'https://TU-PROYECTO.supabase.co'` / `'TU-PUBLISHABLE-KEY'`, que se completan en Task 11.
- [ ] **Step 1: Test que falla** — `supabase.client.spec.ts`: con `provideSupabase()`, `SUPABASE_CLIENT` tiene `auth.getSession` y dos `inject` devuelven la misma instancia.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar; agregar `provideSupabase()` a `app.config.ts`.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS. Anotar el tamaño inicial: el aviso salta a los 500 kB y el error a 1 MB; no subir esos límites sin consultarlo.
- [ ] **Step 5:** Commit `feat(core): add supabase client and environments`.

---

### Task 2: PermissionsService y directiva `hasPermission`

**Files:**
- Complete: `src/app/core/auth/permissions.service.ts` (+ `.spec.ts`), `src/app/shared/directives/has-permission.directive.ts` (+ `.spec.ts`)

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`.
- Produces:
  ```ts
  // permissions.service.ts (@Service())
  readonly permissions: Signal<ReadonlySet<PermissionCode>>;
  has(code: PermissionCode): boolean;
  hasAll(codes: readonly PermissionCode[]): boolean;
  load(): Promise<boolean>;   // rpc('my_permissions'); en error devuelve false y conserva los permisos anteriores
  clear(): void;
  // has-permission.directive.ts — estructural: *hasPermission="'users.manage'"; acepta uno o varios (exige todos)
  ```
  La directiva crea/destruye la vista con un `effect` que lee `permissions()`.
- [ ] **Step 1: Tests que fallan:**
  - `load()` con `['users.manage']` ⇒ `has('users.manage')` true, `has('payments.create')` false.
  - `load()` en error sin carga previa ⇒ set vacío; en error después de una carga correcta ⇒ **conserva los permisos** y devuelve `false`. *(Review Focus 7)*
  - `hasAll(['a','b'])` con `{a}` ⇒ false; `clear()` ⇒ set vacío.
  - Directiva: `<p *hasPermission="'a'">visible</p>` se muestra con `{a}` y desaparece tras `clear()`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): add permissions service and hasPermission directive`.

---

### Task 3: AuthService, errores y arranque

**Files:**
- Complete: `src/app/core/auth/auth-errors.ts` (+ `.spec.ts`), `src/app/core/auth/auth.service.ts` (+ `.spec.ts`)
- Modify: `src/app/app.config.ts`

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`, modelos (Task 1); `PermissionsService.load()/clear()` (Task 2).
- Produces (`translateAuthError` y `translateDataError` conservan su firma):
  ```ts
  // auth.service.ts (@Service())
  readonly session: Signal<Session | null>;
  readonly profile: Signal<UserProfile | null>;
  readonly authenticated: Signal<boolean>;   // computed: hay sesión, profile.active y permisos cargados al menos una vez
  readonly signOutNotice: Signal<string>;    // '' o motivo que muestra el login
  initialize(): Promise<void>;               // idempotente; nunca rechaza
  whenReady(): Promise<void>;                // termina con initialize() o a los 5 segundos, lo que ocurra primero
  signIn(email: string, password: string): Promise<AuthResult>;
  signOut(notice?: string): Promise<void>;   // solo este dispositivo: scope 'local'
  requestPasswordReset(email: string): Promise<AuthResult>;  // { ok: true } salvo error de red o de límite
  changePassword(newPassword: string): Promise<AuthResult>;
  refresh(): Promise<void>;
  ```
- Comportamiento:
  - **Arranque:** `provideAppInitializer` inicia `initialize()` **sin devolver la promesa**, para no bloquear la portada. Los guards esperan `whenReady()`.
  - **Conexión lenta:** si se cumplen los 5 segundos, `signOutNotice` = `La conexión está lenta. Puedes esperar o iniciar sesión de nuevo.` y la carga sigue en segundo plano; si termina bien, el aviso se limpia.
  - **`initialize()`:** se suscribe a `onAuthStateChange`, obtiene `getSession()` y, si hay sesión, ejecuta `refresh()`. Registra `visibilitychange` → `refresh()` si la pestaña es visible y hay sesión.
  - **`onAuthStateChange`:** el callback es síncrono y **no llama a Supabase**; puede bloquear la sesión. Guarda la sesión y difiere el trabajo con `setTimeout(..., 0)`: `SIGNED_IN`/`TOKEN_REFRESHED` → `refresh()`; `SIGNED_OUT` → limpiar sesión, perfil y permisos.
  - **`refresh()`:** lee `from('profiles').select('id, full_name, active, password_set, roles(code)').eq('id', uid).maybeSingle()` y carga permisos. Las llamadas simultáneas comparten la misma promesa.
    - si la sesión cambió mientras se cargaba (salió una persona y entró otra), se descarta el resultado y se carga la nueva;
    - perfil inactivo → `signOut('Tu cuenta fue desactivada')`;
    - sin perfil → `signOut('Tu cuenta no está configurada. Contacta al administrador.')`;
    - falla de red → conserva perfil y permisos; si todavía no se habían cargado ambos, `authenticated()` sigue en false y `signOutNotice` = `No pudimos cargar tu cuenta. Revisa tu conexión e inténtalo de nuevo.` sin cerrar la sesión.
  - **`signIn()`:** espera a que terminen perfil y permisos antes de devolver `{ ok: true }`; si no pudieron cargarse o la cuenta está inactiva, devuelve `ok: false` con el mensaje. Un ingreso correcto limpia `signOutNotice`.
  - **`changePassword()`:** `auth.updateUser({ password })`, luego `rpc('mark_password_set')` y `refresh()`. Si `passwordSet` es false y Supabase responde `same_password`, el primer paso ya se había completado: continuar con el segundo.
- [ ] **Step 1: Tests que fallan** — `auth-errors.spec.ts`:
  - `invalid_credentials` → `Correo o contraseña incorrectos`.
  - `user_banned` → `Tu cuenta está desactivada. Contacta al administrador.`
  - `over_request_rate_limit` / `over_email_send_rate_limit` → `Demasiados intentos. Espera unos minutos e inténtalo de nuevo.`
  - `weak_password` → `La contraseña debe tener al menos 8 caracteres.`
  - `same_password` → `La nueva contraseña debe ser distinta de la anterior.`
  - código desconocido → `Ocurrió un error inesperado. Inténtalo de nuevo.`
  - Datos: `42501` → `No tienes permiso para realizar esta acción.`; y por mensaje del trigger: `cannot_change_own_role_or_status` → `No puedes cambiar tu propio rol o estado.`; `last_super_admin_required` → `Debe quedar al menos un super administrador activo.`; `super_admin_has_no_adjustments` → `Un super administrador no admite ajustes de permisos.`; `super_admin_not_assignable` → `El rol de super administrador no se puede asignar.`; `permission_not_assignable` → `Este permiso no se puede ajustar por usuario.`

  `auth.service.spec.ts` con `SUPABASE_CLIENT` y `PermissionsService` falsos:
  - sin sesión → `authenticated()` false y `load` no llamado; con sesión y perfil activo → true, `profile().role === 'cashier'`.
  - `getSession` que rechaza → `initialize()` y `whenReady()` terminan sin lanzar. *(Review Focus 7)*
  - `getSession` que nunca responde → `whenReady()` termina a los 5 segundos (reloj simulado) con el aviso de conexión lenta. *(Review Focus 7)*
  - `signIn` con `invalid_credentials` → `{ ok: false, message: 'Correo o contraseña incorrectos' }`; con éxito, al resolver ya hay `profile()`.
  - emitir `TOKEN_REFRESHED` no consulta Supabase dentro del callback; la consulta ocurre después.
  - `refresh()` con perfil inactivo → cierra sesión, limpia permisos y `signOutNotice()` = `Tu cuenta fue desactivada`. *(Review Focus 2)*
  - `refresh()` con error de red y perfil cargado → conserva `profile()` y `authenticated()`. *(Review Focus 7)*
  - perfil correcto y permisos con error en la primera carga → `authenticated()` false con el aviso de conexión; no se trata como falta de permisos. *(Review Focus 7)*
  - respuesta tardía de la persona anterior → no reemplaza el perfil de la nueva.
  - `requestPasswordReset('missing@x.com')` sin error de Supabase → `{ ok: true }`.
  - `changePassword` llama `updateUser` y luego `mark_password_set`; con `same_password` y `passwordSet: false` también llama `mark_password_set`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar ambos archivos y el arranque.
- [ ] **Step 4:** `npm test -- --watch=false` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): add auth service and error translation`.

---

### Task 4: Avisos y diálogo de confirmación

**Files:**
- Create: `src/app/shared/components/notifications/notifications.service.ts`, `notifications.ts` (+ `.spec.ts`), `src/app/shared/components/confirm-dialog/confirm-dialog.ts` (+ `.spec.ts`)
- Modify: `src/styles.css` (agregar `toast` a `include`)

**Interfaces:**
- Produces:
  ```ts
  // notifications.service.ts (@Service())
  readonly messages: Signal<readonly { id: number; text: string; type: 'success' | 'error' }[]>;
  show(text: string, type?: 'success' | 'error'): void;  dismiss(id: number): void;
  // confirm-dialog.ts — se abre con Dialog de @angular/cdk/dialog; cierra con true (confirmar) o false (cancelar)
  interface ConfirmDialogData { title: string; message: string; confirmLabel: string; }
  ```
- Comportamiento:
  - **`<app-notifications />`:** `toast` + `alert` en una región `role="status"` presente desde el inicio. Los de éxito se cierran a los 5 segundos; los de error, solo cuando el usuario los cierra. No mueven el foco.
  - **`ConfirmDialog`:** apariencia `card bg-base-100` (no `modal-box`: DaisyUI la deja invisible fuera de su propio `modal`), título enlazado por `aria-labelledby` y foco inicial en "Cancelar".
- [ ] **Step 1: Tests que fallan:** un aviso de éxito desaparece a los 5 segundos y uno de error sigue hasta cerrarlo; "Cancelar" y Escape no confirman; confirmar cierra con `true`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(shared): add notifications and confirm dialog`.

---

### Task 5: Guards, rutas y títulos

**Files:**
- Create: `src/app/app-title.strategy.ts` (+ `.spec.ts`), `src/app/features/dashboard/dashboard.ts` (+ `.spec.ts`)
- Complete: `src/app/core/auth/auth.guards.ts` (+ `.spec.ts`), `src/app/core/layout/shell.ts` (+ `.html`, `.spec.ts`), `src/app/features/not-found/not-found.ts` (+ `.html`, `.spec.ts`), `src/app/features/auth/auth.routes.ts`
- Modify: `src/index.html` (`lang="es"`), `src/app/app.config.ts` (proveer `TitleStrategy`), `src/app/app.routes.ts`, `src/app/app.spec.ts`

**Interfaces:**
- Consumes: `AuthService`, `PermissionsService.hasAll`, `NotificationsService` y `<app-notifications />` (Task 4).
- Produces (cambian de `CanMatchFn` a `CanActivateFn`; todos esperan `whenReady()`):
  ```ts
  export const authReadyGuard: CanActivateFn;     // solo espera y devuelve true
  export const authenticatedGuard: CanActivateFn; // sin acceso → '/login?returnUrl=<state.url>'; profile.passwordSet false → '/new-password'
  export const guestGuard: CanActivateFn;         // autenticado → '/home'
  export const permissionGuard: CanActivateFn;    // lee route.data['permissions']; falta alguno → '/home' y aviso 'No tienes permiso para ver esa página.'
  ```
  Se usa `canActivate` porque un `canMatch` en el Shell (ruta vacía) mandaría al login cualquier dirección inexistente, y porque los guards del padre se evalúan antes que los del hijo.
- Rutas de `app.routes.ts`, en este orden:

  | Ruta | Carga | Guard |
  |---|---|---|
  | `''` (`pathMatch: 'full'`) | `Home`, la portada pública actual | — |
  | `''` | `loadChildren` de `auth.routes`, **una sola vez** | los define `auth.routes` |
  | `''` | `Shell` | `authenticatedGuard` |
  | ↳ `home` | `Dashboard` | — |
  | ↳ `settings` | `Settings` (se agrega en Task 6) | `permissionGuard`, `data: { permissions: ['users.manage'] }` |
  | ↳ `settings/users` | `loadChildren` de `users.routes` | `permissionGuard`, `data: { permissions: ['users.manage'] }` |
  | `**` | `NotFound` | — |

  `auth.routes.ts`: `login` → `Login` y `password-recovery` → `PasswordRecovery` con `guestGuard`; `new-password` → `NewPassword` con `authReadyGuard`. Los componentes ya existen.
- **Títulos:** cada ruta define `title` en español y `AppTitleStrategy` agrega ` · AquaCoop` (p. ej. `Usuarios · AquaCoop`); sin `title`, queda `AquaCoop`. Títulos: `Inicio de sesión`, `Recuperar contraseña`, `Nueva contraseña`, `Panel`, `Ajustes`, `Usuarios`, `Invitar usuario`, `Editar usuario`, `Permisos del usuario`, `Página no encontrada`. La portada conserva `AquaCoop`.
- **Shell mínimo:** `<main id="content" tabindex="-1">` con `<router-outlet />`, `<app-notifications />` y la salida descrita abajo. El resto del layout llega en Task 6.
- **Salida:** un `effect` del Shell navega a `/login` cuando `authenticated()` pasa a false, sea por el botón, por otra pestaña o por desactivación. Al estar en el Shell, no afecta a quien está en la portada.
- [ ] **Step 1: Tests que fallan:**
  - `authenticatedGuard`: sin sesión en `/settings/users` → `/login?returnUrl=%2Fsettings%2Fusers`; autenticado → `true`; con `passwordSet: false` → `/new-password`; no decide hasta que `whenReady()` termina. *(Review Focus 5 y 6)*
  - `guestGuard` autenticado → `/home`. `permissionGuard` sin el permiso → `/home` y un aviso; con él → `true`.
  - `RouterTestingHarness`: con sesión, `/settings/users` termina en `/settings/users`; `/login` carga `Login`; `/` carga `Home` aunque `whenReady()` nunca termine; una dirección inexistente sin sesión muestra `NotFound`.
  - Títulos: `/login` → `Inicio de sesión · AquaCoop`; `/` → `AquaCoop`.
  - Shell: al pasar `authenticated()` a false navega a `/login`. *(Review Focus 2)*
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar guards, rutas, títulos, Shell mínimo, Dashboard (`Bienvenido, {nombre}`) y NotFound (con enlace a `/`). En `app.spec.ts`, reemplazar la prueba que exige tres rutas y `redirectTo: ''`, y proveer un `SUPABASE_CLIENT` falso.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): add guards and protected routes`.

---

### Task 6: Layout interno

**Files:**
- Create: `src/app/core/layout/nav-menu/nav-menu.ts`, `src/app/core/layout/account-menu/account-menu.ts`, `src/app/shared/components/page-header/page-header.ts`, `src/app/shared/components/user-avatar/user-avatar.ts`, `src/app/features/settings/settings.ts` (cada uno con su `.spec.ts`)
- Modify: `src/app/core/layout/shell.ts` (+ `.html`, `.spec.ts`), `src/app/app.routes.ts` (ruta `settings`), `src/app/features/dashboard/dashboard.ts` (usar `PageHeader`), `src/styles.css` (agregar `navbar` y `avatar` a `include`)

**Interfaces:**
- Consumes: `AuthService.profile/signOut`, `ROLE_LABELS`, directiva `hasPermission`, `ThemePicker` existente, Shell mínimo (Task 5).
- Produces:
  ```ts
  // user-avatar.ts — <app-user-avatar [name]="..." />; decorativo (aria-hidden), siempre junto a un texto o aria-label
  name = input.required<string>();
  // page-header.ts — la acción principal se proyecta como contenido
  title = input.required<string>();  subtitle = input('');
  backLink = input('');  backLabel = input('');
  ```
- **UserAvatar:** círculo `avatar avatar-placeholder` con las iniciales de la primera y la última palabra; con una sola palabra, una inicial.
- **NavMenu:** `<nav aria-label="Principal">` con lista `menu`, ícono (SVG con `aria-hidden="true"`) y texto. Los enlaces salen de un arreglo (texto, ícono, ruta, grupo, permiso opcional), para que cada módulo agregue una línea. Dos grupos separados por una línea: trabajo diario (`Inicio`) y configuración (`Ajustes` → `users.manage`). Un grupo sin enlaces visibles no muestra la línea. Enlace activo con `routerLinkActive="menu-active"` y `ariaCurrentWhenActive="page"`; `Ajustes` sigue activo en sus subpáginas. No agregar enlaces a módulos que todavía no existen (Miembros, Conexiones, Lecturas, Facturación, Cobros, Tarifas).
- **AccountMenu:** botón redondo con `<app-user-avatar>` y `aria-label="Cuenta de {nombre}"`. Abre un panel con el overlay de CDK: nombre, rol (`ROLE_LABELS`), `<app-theme-picker variant="menu" />` y "Cerrar sesión". Es un panel con `aria-expanded`, no `role="menu"`, porque contiene el selector de temas. Cierra con Escape, clic afuera o al navegar, y devuelve el foco al botón; elegir un tema no lo cierra.
- **Shell:** `<header class="navbar">` con la marca (gota + "AquaCoop", enlace a `/home`) a la izquierda y AccountMenu a la derecha. En escritorio (`lg:`), NavMenu fijo al costado; en pantallas pequeñas, botón "Abrir menú" que lo muestra desde la izquierda, con la marca arriba, en un `Dialog` de `@angular/cdk/dialog` (atrapa el foco, cierra con Escape, clic afuera y al navegar, y devuelve el foco al botón). `<router-outlet />` dentro de `<main id="content" tabindex="-1">`; "Saltar al contenido" como primer elemento enfocable, que enfoca `<main>` por código (con `<base href="/">`, un enlace `#content` llevaría a la portada); `<app-notifications />`. Sin campana de notificaciones: nada las genera todavía.
- **PageHeader:** `<h1>`, subtítulo opcional, enlace para volver opcional (flecha + texto) y espacio para la acción principal, que en celular ocupa todo el ancho.
- **Settings:** lista de enlaces a cada sección de configuración, filtrada por permisos; por ahora, solo `Usuarios`.
- [ ] **Step 1: Tests que fallan:**
  - UserAvatar: `Ana María Pérez` → `AP`; `Ana` → `A`.
  - NavMenu: sin permisos muestra solo `Inicio`, sin línea divisoria; con `users.manage`, también `Ajustes`, que queda activo en `/settings/users`.
  - AccountMenu: muestra nombre y rol; "Cerrar sesión" llama `signOut`; Escape cierra y devuelve el foco; cambiar el tema no lo cierra.
  - PageHeader: muestra el enlace para volver y el subtítulo solo si se le pasan.
  - Shell: "Saltar al contenido" enfoca `<main>` sin cambiar la dirección; "Abrir menú" abre el diálogo y una navegación lo cierra.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(layout): add app shell navigation and account menu`.

---

### Task 7: Cierre de sesión por inactividad

**Files:**
- Create: `src/app/core/auth/idle.service.ts` (+ `.spec.ts`), `src/app/core/auth/session-timeout-dialog/session-timeout-dialog.ts` (+ `.spec.ts`)
- Modify: `src/app/core/auth/auth.service.ts` (+ `.spec.ts`), `src/app/core/auth/auth.guards.ts` (+ `.spec.ts`), `src/app/core/layout/shell.ts` (+ `.spec.ts`)

**Interfaces:**
- Consumes: `AuthService.signOut` (Task 3), `Dialog` de `@angular/cdk/dialog`.
- Produces:
  ```ts
  // idle.service.ts (@Service())
  export const IDLE_LIMIT_MS = 30 * 60_000;
  export const IDLE_WARNING_MS = 2 * 60_000;    // el aviso aparece a los 28 minutos
  readonly state: Signal<'active' | 'warning' | 'expired'>;
  start(): void;  stop(): void;                 // los llama el Shell al crearse y destruirse
  recordActivity(): void;
  hasExpired(): boolean;                        // sin registro previo → false
  ```
  `IdleService` no depende de `AuthService`, para evitar una dependencia circular; el Shell reacciona a `state()`.
- Comportamiento:
  - **Actividad:** `pointerdown`, `keydown` y `scroll`, guardada como máximo una vez cada 10 segundos en `localStorage` (`aquacoop-last-activity`). Así, trabajar en una pestaña mantiene activas las demás. Si `localStorage` falla, usar memoria.
  - **Tiempo:** se compara la hora actual con la última actividad, cada 10 segundos y al volver a la pestaña. No se cuenta con temporizadores largos, que se detienen al suspender el equipo. Al volver, comprobar el vencimiento **antes** de registrar actividad nueva.
  - **Aviso:** diálogo `role="alertdialog"` titulado `¿Sigues ahí?`, con el texto `Tu sesión se cerrará en 2 minutos por inactividad.` y los botones "Seguir conectado" (foco inicial; Escape hace lo mismo) y "Cerrar sesión". Con el aviso abierto, solo esa elección, o actividad en otra pestaña, renueva la sesión. Sin contador segundo a segundo, para no saturar a los lectores de pantalla.
  - **Reinicio:** `start()` y `recordActivity()` recalculan `state()` antes de que el Shell lo lea, y `signOut()` borra `aquacoop-last-activity`. Un vencimiento anterior nunca cierra una sesión nueva.
  - **Vencimiento:** el Shell cierra el aviso y llama `signOut('Tu sesión se cerró por inactividad.')`.
  - **Al volver más tarde:** `authenticatedGuard`, después de comprobar `passwordSet`, cierra la sesión con el mismo mensaje si `hasExpired()`. No se comprueba en `initialize()`, porque cerraría sesiones recién abiertas desde un enlace del correo.
  - `signIn()` y `changePassword()` correctos llaman `recordActivity()`. Los eventos `SIGNED_IN` y `TOKEN_REFRESHED` no cuentan como actividad: Supabase los emite sin que la persona haga nada.
- [ ] **Step 1: Tests que fallan** (reloj simulado): *(Review Focus 8)*
  - a los 28 minutos sin uso → `warning`; a los 30 → `expired`; una tecla a los 20 minutos reinicia la cuenta.
  - actividad registrada por otra pestaña mantiene `active` y cierra el aviso.
  - un salto de reloj de 8 horas y volver a la pestaña → `expired`, no `active`.
  - "Seguir conectado" y Escape vuelven a `active`; "Cerrar sesión" llama `signOut`.
  - vence, la persona vuelve a ingresar → `state()` es `active` y la sesión nueva sigue abierta.
  - Shell: `expired` llama `signOut('Tu sesión se cerró por inactividad.')` una sola vez; al destruirse llama `stop()`.
  - `authenticatedGuard` con sesión y `hasExpired()` true → cierra la sesión y va a `/login`; un invitado sin contraseña va a `/new-password` aunque haya un registro antiguo.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): sign out after 30 minutes of inactivity`.

---

### Task 8: Login, recuperación y nueva contraseña

**Files:**
- Complete: `src/app/features/auth/login/login.ts` (+ `.html`, `.spec.ts`), `password-recovery/password-recovery.ts` (+ `.html`, `.spec.ts`), `new-password/new-password.ts` (+ `.html`, `.spec.ts`)
- Modify: `src/app/features/home/home.html` (+ `home.spec.ts`), `src/styles.css` (agregar `loading` a `include`)

**Interfaces:**
- Consumes: `AuthService.signIn/requestPasswordReset/changePassword/session/signOutNotice`, `Router`, query param `returnUrl`.
- Comportamiento:
  - **Login:** conservar el diseño actual y conectarle la lógica. **No cambiar las cifras fijas (1.240, 1.586 y 12) ni los círculos del panel:** el usuario decidió dejarlos así por ahora.
    - Campos `email` (required, email) y `password` (required).
    - El botón **conserva el texto "Iniciar sesión"**, pasa a `type="submit"` y, mientras envía, se deshabilita y muestra `loading loading-spinner` (`aria-hidden="true"`).
    - "¿Olvidaste tu contraseña?" pasa de botón a enlace hacia `/password-recovery`.
    - El botón del ojo alterna la visibilidad y su `aria-label` (`Mostrar contraseña` / `Ocultar contraseña`).
    - Quitar la casilla "Recordarme": la sesión siempre se conserva hasta cerrarla o hasta 30 minutos sin uso.
    - Quitar `role="alert"` del aviso informativo fijo; ese rol queda solo para errores (`alert alert-error`).
    - `signOutNotice()` se muestra arriba si no está vacío.
    - Éxito → navega a `returnUrl` (solo si empieza con `/` y no con `//` ni `/\`) o a `/home`.
    - Si `authenticated()` pasa a true con el login abierto (carga lenta que terminó), navega igual que tras un ingreso.
  - **PasswordRecovery:** campo `email`; al enviar muestra el mensaje neutro de Global Constraints. Solo un error de red o de límite muestra otro mensaje. Enlace para volver al login.
  - **NewPassword:** si no hay `session()` o el fragmento trae `error_code=otp_expired`, muestra `El enlace venció o ya fue usado.` y un enlace a `/password-recovery`. Si no, campos `password` (minLength 8) y `confirmation` (`Las contraseñas no coinciden`); éxito → `/home`.
  - **Portada:** los dos enlaces "Ingresar a mi cuenta (Socios / Lecturadores)" pasan a `Ingresar (personal autorizado)`, porque los socios todavía no tienen acceso.
  - PasswordRecovery y NewPassword siguen el estilo del login e incluyen `<app-theme-picker />`.
  - Accesibilidad: un `<h1>` por pantalla, `<label for>` en cada campo, clase `input` (más `input-error` si es inválido), errores en `<p class="text-error">` vinculados con `aria-describedby` y `aria-invalid`, foco al primer campo inválido al enviar y foco al error del servidor.
- [ ] **Step 1: Tests que fallan:**
  - Login: enviar vacío no llama `signIn` y muestra `El correo es obligatorio`; credenciales válidas llaman `signIn('a@b.com','12345678')` y navegan a `/settings/users` con `returnUrl=/settings/users`; `returnUrl=//malicious.com` navega a `/home`; un error muestra su texto en `[role=alert]`; doble clic llama `signIn` una sola vez; el ojo alterna el tipo del campo; no existe `#remember`; el botón dice `Iniciar sesión`.
  - Actualizar en `login.spec.ts` las pruebas que esperan "Recordarme", botones sin función y `role="alert"` en el aviso fijo.
  - PasswordRecovery: tras enviar muestra el mensaje neutro exacto.
  - NewPassword: sin sesión muestra `El enlace venció o ya fue usado.` *(Review Focus 1)*; con sesión, contraseñas distintas muestran `Las contraseñas no coinciden` y no llaman `changePassword`; con `abc` muestra `Mínimo 8 caracteres`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar con Signal Forms (`form`, `FormField`, `submit`, `required`, `email`, `minLength`, `validate`).
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual con el backend local: iniciar sesión, recuperar la contraseña y abrir el enlace de la bandeja local → Expected: define la contraseña y entra a `/home`. Revisar las tres pantallas con axe.
- [ ] **Step 5:** Commit `feat(auth): add login, password recovery and new password screens`.

---

### Task 9: Lista, alta y edición de usuarios

**Files:**
- Complete: `src/app/features/users/users.routes.ts`, `users.models.ts`, `users.service.ts` (+ `.spec.ts`), `user-list/user-list.ts` (+ `.html`, `.spec.ts`), `user-form/user-form.ts` (+ `.html`, `.spec.ts`)
- Create: `src/app/features/users/user-actions/user-actions.ts` (+ `.html`, `.spec.ts`)
- Modify: `src/styles.css` (agregar `table`, `badge` y `select` a `include`)

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`, `translateDataError`, `ROLE_LABELS`, `AuthService.profile`, Task 4, `list_users()` y `supabase.functions.invoke('admin-users', { body })`.
- Produces (`UserListItem`, `NewUser` y `OperationResult` ya existen):
  ```ts
  // users.service.ts (@Service())
  list(): Promise<OperationResult<UserListItem[]>>;
  get(id: string): Promise<OperationResult<UserListItem | null>>;   // rpc('list_users') filtrado por id; null si no existe
  invite(user: NewUser): Promise<OperationResult<string>>;
  update(id: string, changes: { fullName: string; role?: StaffRoleCode }): Promise<OperationResult>;
  deactivate(id: string): Promise<OperationResult>;  reactivate(id: string): Promise<OperationResult>;
  resendInvitation(id: string): Promise<OperationResult>;  sendPasswordReset(id: string): Promise<OperationResult>;
  ```
  Rutas: `''` → `UserList`, `new` → `UserForm`, `:id/edit` → `UserForm`, `:id/permissions` → `UserPermissions` (se completa en Task 10).
- Comportamiento:
  - **Errores de la función:** en respuestas 4xx/5xx, `invoke` devuelve un `FunctionsHttpError` cuyo cuerpo se lee con `await error.context.json()`; de ahí sale `message`. Si no se puede leer, usar el mensaje genérico.
  - **Rol al guardar:** `update` recibe el código (`cashier`) y obtiene el `role_id` de la tabla `roles` por `code`; no escribir los números en el código.
  - **Abrir o recargar `:id/edit` y `:id/permissions`:** ambas pantallas cargan a la persona con `get(id)` y muestran estado de carga, error con "Reintentar" y, si no existe, `Usuario no encontrado` con enlace a `/settings/users`.
  - **Propia cuenta:** tras guardar el propio nombre, llamar `AuthService.refresh()` para actualizar la barra superior.
  - **Lista:** encabezado con el total (`4 usuarios`) y la acción "Invitar usuario". En escritorio (`lg:`), `<table class="table">` con Nombre, Correo, Rol, Estado (`Activo` / `Inactivo` / `Invitación pendiente` como `badge` con texto) y `UserActions` por fila (`@angular/aria/menu`, apariencia `menu`, panel con el overlay de CDK): Editar, Permisos (oculto para super admin), Reenviar invitación (solo pendientes activos), Enviar restablecimiento (solo activos), Desactivar/Reactivar (con `ConfirmDialog`; oculto en la propia cuenta). El resultado de cada acción se muestra con `NotificationsService`. Incluye estados de carga, error con "Reintentar" y lista vacía.
  - **Estado:** un solo `badge` por persona, con esta prioridad: `Inactivo`, `Invitación pendiente`, `Activo`. Un invitado desactivado se muestra como `Inactivo` y no se le puede reenviar la invitación hasta reactivarlo.
  - **`UserActions`:** componente propio, usado en la tabla y en las filas, con `aria-label="Acciones de {nombre}"`. Contiene el menú y las confirmaciones, y avisa a la lista cuando debe recargarse.
  - **Lista en celular:** `<ul>` con una fila por persona: `<app-user-avatar>`, nombre, rol y correo debajo, estado como `badge` y `UserActions`. No usa la flecha de los mockups, porque cada persona tiene varias acciones y no una ficha.
  - **Formulario:** `PageHeader` con enlace para volver a "Usuarios"; tarjeta con las secciones "Identidad" (nombre, correo) y "Acceso" (rol). Crear = nombre (required), correo (required, email) y rol (`<select class="select">` nativo con `cashier` y `meter_reader`); editar = nombre y rol, con el correo de solo lectura. Si la persona es super administrador, el rol se muestra como texto y `update` no lo envía. Al invitar: `Invitación enviada a {correo}`.
  - **Super administrador:** es solo quien creó el sistema; la aplicación no ofrece ese rol y la base de datos lo rechaza. `NewUser.role` es `StaffRoleCode`.
- [ ] **Step 1: Tests que fallan:**
  - `invite` con un error cuyo `context.json()` devuelve `{ error: 'email_exists', message: 'Ya existe un usuario con ese correo' }` → `{ ok: false, message: 'Ya existe un usuario con ese correo' }`. *(Review Focus 4)*
  - `update` que devuelve 0 filas → `No tienes permiso para realizar esta acción.`; con error `42501` → el mismo mensaje. *(Review Focus 3)*
  - Estado: un pendiente inactivo muestra `Inactivo` y no ofrece `Reenviar invitación` ni `Enviar restablecimiento`.
  - Super administrador: al editarlo, el rol aparece como texto, no hay `select` y `update` se llama solo con `fullName`.
  - Lista: un pendiente muestra `Invitación pendiente` y `Reenviar invitación`; un super admin no muestra `Permisos`; la propia cuenta no muestra `Desactivar`; cancelar no desactiva y confirmar llama `deactivate(id)` una vez.
  - `update` con rol `cashier` envía el `role_id` que devuelve la tabla `roles`; `get` de un id inexistente → `{ ok: true, value: null }`.
  - Formulario: abrir directamente `/settings/users/<id>/edit` carga los datos; un id inexistente muestra `Usuario no encontrado`; editar la propia cuenta llama `refresh()`; correo inválido no llama `invite`; el select ofrece solo `Administrador (Cajero)` y `Lector de medidores`; una invitación exitosa navega a `/settings/users` y muestra `Invitación enviada a a@b.com`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual con `supabase functions serve` activo: invitar a un cajero; abrir la invitación e intentar ir a `/home` sin crear contraseña (debe volver a `/new-password`); crearla y entrar; confirmar que no ve "Usuarios" ni puede abrir `/settings/users`; desactivarlo como super admin y confirmar que, al volver a su pestaña, sale al login con `Tu cuenta fue desactivada`.
- [ ] **Step 5:** Commit `feat(users): add user list, invitations and editing`.

---

### Task 10: Permisos por usuario

**Files:**
- Complete: `src/app/features/users/user-permissions/user-permissions.ts` (+ `.html`, `.spec.ts`)
- Modify: `src/app/features/users/users.service.ts` (+ `.spec.ts`), `users.models.ts` (agregar `moduleLabel: string` a `UserPermission`), `src/styles.css` (agregar `fieldset` y `join` a `include`)

**Interfaces:**
- Produces:
  ```ts
  // users.service.ts
  permissionsFor(userId: string): Promise<OperationResult<UserPermission[]>>;   // solo permisos con assignable = true
  setPermission(userId: string, permissionId: number, adjustment: 'grant' | 'revoke' | 'none'): Promise<OperationResult>; // 'none' = delete
  ```
- Comportamiento: `PageHeader` con el nombre de la persona como subtítulo, cargada con `get(id)` (Task 9), y enlace para volver a "Usuarios"; una tarjeta por módulo; lista agrupada por `module`, con `moduleLabel` como título; cada permiso con un `<fieldset>` cuya `<legend>` es la descripción y tres radios nativos (`join` con `join-item btn`): `Según rol`, `Conceder`, `Revocar`, y el estado efectivo (`Tiene el permiso` / `No tiene el permiso`). Si falla el guardado, la opción vuelve a su valor anterior y se muestra el error. Si la persona es super administrador (dirección abierta a mano), muestra `Un super administrador tiene todos los permisos.` en lugar de las opciones. Sin permisos asignables: `No hay permisos ajustables todavía. Se agregarán con cada módulo.`
- [ ] **Step 1: Tests que fallan:**
  - `setPermission(u, 3, 'revoke')` llama `upsert` con `{ user_id: u, permission_id: 3, type: 'revoke' }`; `'none'` llama `delete` con `user_id = u` y `permission_id = 3`, y 0 filas devueltas → `No tienes permiso para realizar esta acción.` *(Review Focus 3)*
  - `permissionsFor` calcula `effective`: `inheritedFromRole = true` con `revoke` ⇒ false; `inheritedFromRole = false` con `grant` ⇒ true.
  - Pantalla: un super administrador muestra su texto y ninguna opción; sin permisos asignables muestra el texto exacto; elegir `Revocar` llama `setPermission(id, permissionId, 'revoke')`; un error restaura la opción anterior.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(users): add per-user permission adjustments`.

---

### Task 11: Documentación y verificación final

**Files:**
- Modify: `README.md`, `README.es.md`, `docs/pendientes.md`, `src/environments/environment.ts` (los valores reales los completa el usuario)

**Interfaces:** ninguna nueva.

- [ ] **Step 1:** Completar `README.md` (inglés) y `README.es.md` (traducción), y quitar de ambos el aviso de que la app no está conectada: `npm start`, `npm test` y cómo completar `environment.ts` con URL y publishable key (Project Settings → API). Marcar en `docs/pendientes.md` el menú completo de temas.
- [ ] **Step 2:** Verificar con el backend local: `npm start` e iniciar sesión con el super admin local → Expected: entra a `/home`. Revisar con axe el Shell, la lista, el formulario y los permisos.
- [ ] **Step 3:** Commit `docs: add frontend setup guide`.
