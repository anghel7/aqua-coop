# Autenticación (frontend: Angular) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantallas de login, recuperación y nueva contraseña, rutas protegidas, layout interno y gestión de usuarios para el super administrador.

**Architecture:** Angular 22 (standalone, signals, zoneless) consume la sesión y los permisos efectivos vía `supabase-js`, y los usa solo para mostrar/ocultar rutas y elementos. La seguridad real la aplica el backend con RLS.

**Tech Stack:** Angular 22, DaisyUI 5 + Tailwind CSS 4, Angular Aria + Angular CDK, `@supabase/supabase-js` v2, Vitest (`ng test`).

**Spec:** `docs/superpowers/specs/2026-12-05-auth-design.md`

**Plan relacionado:** `docs/superpowers/plans/2026-12-05-auth-backend.md`. Las pruebas automáticas usan un Supabase simulado y no requieren el backend; las pruebas manuales (Task 6 a 9) requieren ese plan terminado y el stack local encendido.

## Global Constraints

- **Idioma:** archivos, carpetas, clases, variables, tipos, ids, pruebas y commits en inglés. En español solo lo que ve el usuario: textos, mensajes, `aria-label`, títulos y direcciones (`/inicio`, `/usuarios`, `/recuperar-contrasena`, `/nueva-contrasena`; `/login` se conserva).
- **Los archivos marcados "Complete" ya existen:** completarlos, no crear duplicados. Conservar los nombres y tipos ya definidos en `src/app`.
- Angular: standalone sin `standalone: true`; sin `changeDetection` explícito; `input()/output()/model()`; `inject()`; `@Service()` para singletons; control flow nativo; sin `ngClass`/`ngStyle`/`CommonModule`; rutas lazy. Ver `CLAUDE.md`.
- Formularios con Signal Forms (`@angular/forms/signals`); modelos sin `null`/`undefined` (usar `''`, `0`, `[]`).
- UI con **DaisyUI** (requerimiento del cliente); **no instalar Angular Material**.
  - DaisyUI y Tailwind definen la apariencia; el comportamiento interactivo (menús, diálogos, foco) lo dan elementos nativos, Angular Aria y Angular CDK. No usar los mecanismos de apertura de DaisyUI (`dropdown`, `modal-toggle`, `drawer-toggle`).
  - Reutilizar primero componentes DaisyUI, luego utilidades Tailwind; CSS propio solo si ninguno alcanza. Colores siempre desde los tokens del tema (`primary`, `base-100`, `error`…), nunca valores fijos.
  - `src/styles.css` carga solo los componentes DaisyUI listados en `include`: agregar ahí cada componente nuevo, o sus clases no tendrán estilo.
  - Si el skill `aquacoop-ui` contradice estas reglas (menciona Angular Material), prevalecen estas reglas.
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
| Enlaces de correo hacia `/nueva-contrasena` | Task 6 |
| `list_users()`, `profiles`, `roles`, Edge Function `admin-users` | Task 7 |
| `permissions`, `role_permissions`, `user_permissions` | Task 8 |

**Rechazos de RLS:** un `insert` no permitido falla con `42501`, pero un `update` o `delete` **no da error: afecta 0 filas**. Toda edición o borrado agrega `.select()` y trata 0 filas como falta de permiso.

## Review Focus

1. **Enlace vencido o ya usado** → `/nueva-contrasena` muestra `El enlace venció o ya fue usado.` con enlace a `/recuperar-contrasena`. (Task 6)
2. **Usuario desactivado con sesión abierta** → al volver a la pestaña o renovarse el token, se cierra la sesión, sale de la pantalla interna y el login muestra `Tu cuenta fue desactivada`. (Task 3 y 5)
3. **Permiso revocado con la pantalla abierta** → la escritura muestra `No tienes permiso para realizar esta acción.`, nunca un éxito falso. (Task 3, 7 y 8)
4. **Invitar un correo ya registrado** → muestra `Ya existe un usuario con ese correo`. (Task 7)
5. **Recargar una ruta interna** (p. ej. `/usuarios`) → no redirige a `/login` si hay sesión; si no la hay, tras el login vuelve a la dirección original. (Task 5 y 6)
6. **Invitado que no creó su contraseña** → cualquier ruta interna lo lleva a `/nueva-contrasena`. (Task 5)
7. **Falla de red** → la portada abre siempre y los permisos ya cargados se conservan. (Task 2, 3 y 5)

---

## Estructura de archivos

`+` nuevo · `~` ya existe, se completa o modifica. Cada archivo con lógica lleva su `.spec.ts`.

```
src/
  environments/
    + environment.ts, environment.development.ts          (Task 1)
  ~ styles.css                                            (Task 4 a 8)
  app/
    ~ app.config.ts                                       (Task 1, Task 3)
    ~ app.routes.ts, app.spec.ts                          (Task 5)
    core/
      supabase/+ supabase.client.ts                       (Task 1)
      auth/~ auth.models.ts                               (Task 1)
      auth/~ permissions.service.ts                       (Task 2)
      auth/~ auth-errors.ts, auth.service.ts              (Task 3)
      auth/~ auth.guards.ts                               (Task 5)
      layout/~ shell.ts                                   (Task 5)
      layout/nav-menu/+ nav-menu.ts                       (Task 5)
    shared/
      directives/~ has-permission.directive.ts            (Task 2)
      components/notifications/+ notifications.service.ts, notifications.ts   (Task 4)
      components/confirm-dialog/+ confirm-dialog.ts       (Task 4)
    features/
      dashboard/+ dashboard.ts                            (Task 5)
      not-found/~ not-found.ts                            (Task 5)
      home/~ home.html                                    (Task 6)
      auth/~ auth.routes.ts                               (Task 5)
      auth/~ login/, password-recovery/, new-password/    (Task 6)
      users/~ users.routes.ts, users.models.ts, users.service.ts   (Task 7, Task 8)
      users/~ user-list/, user-form/                      (Task 7)
      users/~ user-permissions/                           (Task 8)
~ README.md                                               (Task 9)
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
  export const ROLE_LABELS: Readonly<Record<RoleCode, string>>;        // nombres en español
  export interface UserProfile { id: string; fullName: string; role: RoleCode; active: boolean; passwordSet: boolean; }
  ```
  `PermissionCode` y `AuthResult` quedan como están. `environment.development.ts` usa la URL y publishable key locales de `supabase start` (son públicas); `environment.ts` deja `'https://TU-PROYECTO.supabase.co'` / `'TU-PUBLISHABLE-KEY'`, que se completan en Task 9.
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
  readonly authenticated: Signal<boolean>;   // computed: hay sesión y profile.active
  readonly signOutNotice: Signal<string>;    // '' o motivo que muestra el login
  initialize(): Promise<void>;               // idempotente; nunca rechaza
  whenReady(): Promise<void>;                // termina cuando initialize() terminó
  signIn(email: string, password: string): Promise<AuthResult>;
  signOut(notice?: string): Promise<void>;   // solo este dispositivo: scope 'local'
  requestPasswordReset(email: string): Promise<AuthResult>;  // { ok: true } salvo error de red o de límite
  changePassword(newPassword: string): Promise<AuthResult>;
  refresh(): Promise<void>;
  ```
- Comportamiento:
  - **Arranque:** `provideAppInitializer` inicia `initialize()` **sin devolver la promesa**, para no bloquear la portada. Los guards esperan `whenReady()`.
  - **`initialize()`:** se suscribe a `onAuthStateChange`, obtiene `getSession()` y, si hay sesión, ejecuta `refresh()`. Registra `visibilitychange` → `refresh()` si la pestaña es visible y hay sesión.
  - **`onAuthStateChange`:** el callback es síncrono y **no llama a Supabase**; puede bloquear la sesión. Guarda la sesión y difiere el trabajo con `setTimeout(..., 0)`: `SIGNED_IN`/`TOKEN_REFRESHED` → `refresh()`; `SIGNED_OUT` → limpiar sesión, perfil y permisos.
  - **`refresh()`:** lee `from('profiles').select('id, full_name, active, password_set, roles(code)').eq('id', uid).maybeSingle()` y carga permisos. Las llamadas simultáneas comparten la misma promesa.
    - perfil inactivo → `signOut('Tu cuenta fue desactivada')`;
    - sin perfil → `signOut('Tu cuenta no está configurada. Contacta al administrador.')`;
    - falla de red → conserva perfil y permisos; si no había perfil, `signOutNotice` = `No pudimos cargar tu cuenta. Revisa tu conexión e inténtalo de nuevo.` sin cerrar la sesión.
  - **`signIn()`:** espera a que terminen perfil y permisos antes de devolver `{ ok: true }`; si no pudieron cargarse o la cuenta está inactiva, devuelve `ok: false` con el mensaje. Un ingreso correcto limpia `signOutNotice`.
  - **`changePassword()`:** `auth.updateUser({ password })`, luego `rpc('mark_password_set')` y `refresh()`. Si `passwordSet` es false y Supabase responde `same_password`, el primer paso ya se había completado: continuar con el segundo.
- [ ] **Step 1: Tests que fallan** — `auth-errors.spec.ts`:
  - `invalid_credentials` → `Correo o contraseña incorrectos`.
  - `user_banned` → `Tu cuenta está desactivada. Contacta al administrador.`
  - `over_request_rate_limit` / `over_email_send_rate_limit` → `Demasiados intentos. Espera unos minutos e inténtalo de nuevo.`
  - `weak_password` → `La contraseña debe tener al menos 8 caracteres.`
  - `same_password` → `La nueva contraseña debe ser distinta de la anterior.`
  - código desconocido → `Ocurrió un error inesperado. Inténtalo de nuevo.`
  - Datos: `42501` → `No tienes permiso para realizar esta acción.`; y por mensaje del trigger: `cannot_change_own_role_or_status` → `No puedes cambiar tu propio rol o estado.`; `last_super_admin_required` → `Debe quedar al menos un super administrador activo.`; `super_admin_has_no_adjustments` → `Un super administrador no admite ajustes de permisos.`; `permission_not_assignable` → `Este permiso no se puede ajustar por usuario.`

  `auth.service.spec.ts` con `SUPABASE_CLIENT` y `PermissionsService` falsos:
  - sin sesión → `authenticated()` false y `load` no llamado; con sesión y perfil activo → true, `profile().role === 'cashier'`.
  - `getSession` que rechaza → `initialize()` y `whenReady()` terminan sin lanzar. *(Review Focus 7)*
  - `signIn` con `invalid_credentials` → `{ ok: false, message: 'Correo o contraseña incorrectos' }`; con éxito, al resolver ya hay `profile()`.
  - emitir `TOKEN_REFRESHED` no consulta Supabase dentro del callback; la consulta ocurre después.
  - `refresh()` con perfil inactivo → cierra sesión, limpia permisos y `signOutNotice()` = `Tu cuenta fue desactivada`. *(Review Focus 2)*
  - `refresh()` con error de red y perfil cargado → conserva `profile()` y `authenticated()`. *(Review Focus 7)*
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

### Task 5: Guards, rutas y layout

**Files:**
- Create: `src/app/core/layout/nav-menu/nav-menu.ts` (+ `.spec.ts`), `src/app/features/dashboard/dashboard.ts` (+ `.spec.ts`)
- Complete: `src/app/core/auth/auth.guards.ts` (+ `.spec.ts`), `src/app/core/layout/shell.ts` (+ `.html`, `.spec.ts`), `src/app/features/not-found/not-found.ts` (+ `.html`, `.spec.ts`), `src/app/features/auth/auth.routes.ts`
- Modify: `src/app/app.routes.ts`, `src/app/app.spec.ts`, `src/styles.css` (agregar `navbar` a `include`)

**Interfaces:**
- Consumes: `AuthService`, `PermissionsService.hasAll`, directiva `hasPermission`, `NotificationsService` (Task 4), `ThemePicker` existente.
- Produces (cambian de `CanMatchFn` a `CanActivateFn`; todos esperan `whenReady()`):
  ```ts
  export const authReadyGuard: CanActivateFn;     // solo espera y devuelve true
  export const authenticatedGuard: CanActivateFn; // sin acceso → '/login?returnUrl=<state.url>'; profile.passwordSet false → '/nueva-contrasena'
  export const guestGuard: CanActivateFn;         // autenticado → '/inicio'
  export const permissionGuard: CanActivateFn;    // lee route.data['permissions']; falta alguno → '/inicio' y aviso 'No tienes permiso para ver esa página.'
  ```
  Se usa `canActivate` porque un `canMatch` en el Shell (ruta vacía) mandaría al login cualquier dirección inexistente, y porque los guards del padre se evalúan antes que los del hijo.
- Rutas de `app.routes.ts`, en este orden:

  | Ruta | Carga | Guard |
  |---|---|---|
  | `''` (`pathMatch: 'full'`) | `Home`, la portada pública actual | — |
  | `''` | `loadChildren` de `auth.routes`, **una sola vez** | los define `auth.routes` |
  | `''` | `Shell` | `authenticatedGuard` |
  | ↳ `inicio` | `Dashboard` | — |
  | ↳ `usuarios` | `loadChildren` de `users.routes` | `permissionGuard`, `data: { permissions: ['users.manage'] }` |
  | `**` | `NotFound` | — |

  `auth.routes.ts`: `login` → `Login` y `recuperar-contrasena` → `PasswordRecovery` con `guestGuard`; `nueva-contrasena` → `NewPassword` con `authReadyGuard`. Los componentes ya existen.
- **NavMenu:** `<nav aria-label="Principal">` con lista `menu`; enlaces definidos en un arreglo (texto, ruta, permiso opcional) para que cada módulo agregue una línea: `Inicio`; `Usuarios` → `users.manage`. Enlace activo con `routerLinkActive="menu-active"` y `ariaCurrentWhenActive="page"`.
- **Shell:** `<header class="navbar">` con nombre del usuario, `<app-theme-picker variant="menu" />` y botón "Cerrar sesión"; en escritorio (`lg:`) NavMenu fijo al costado; en pantallas pequeñas, botón "Abrir menú" que muestra el mismo NavMenu en un `Dialog` de `@angular/cdk/dialog` (atrapa el foco, cierra con Escape y al navegar, y devuelve el foco al botón); `<router-outlet />` dentro de `<main id="contenido">`; enlace "Saltar al contenido" como primer elemento enfocable; `<app-notifications />`.
- **Salida:** un `effect` del Shell navega a `/login` cuando `authenticated()` pasa a false, sea por el botón, por otra pestaña o por desactivación. Al estar en el Shell, no afecta a quien está en la portada.
- [ ] **Step 1: Tests que fallan:**
  - `authenticatedGuard`: sin sesión en `/usuarios` → `/login?returnUrl=%2Fusuarios`; autenticado → `true`; con `passwordSet: false` → `/nueva-contrasena`; no decide hasta que `whenReady()` termina. *(Review Focus 5 y 6)*
  - `guestGuard` autenticado → `/inicio`. `permissionGuard` sin el permiso → `/inicio` y un aviso; con él → `true`.
  - `RouterTestingHarness`: con sesión, `/usuarios` termina en `/usuarios`; `/login` carga `Login`; `/` carga `Home` aunque `whenReady()` nunca termine; una dirección inexistente sin sesión muestra `NotFound`.
  - NavMenu: sin permisos muestra solo `Inicio`; con `users.manage`, también `Usuarios`.
  - Shell: "Cerrar sesión" llama `signOut`; al pasar `authenticated()` a false navega a `/login`; "Abrir menú" abre el diálogo y una navegación lo cierra. *(Review Focus 2)*
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar guards, rutas, NavMenu, Shell, Dashboard (`Bienvenido, {nombre}`) y NotFound (con enlace a `/`). En `app.spec.ts`, reemplazar la prueba que exige tres rutas y `redirectTo: ''`, y proveer un `SUPABASE_CLIENT` falso.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): add guards, protected routes and app shell`.

---

### Task 6: Login, recuperación y nueva contraseña

**Files:**
- Complete: `src/app/features/auth/login/login.ts` (+ `.html`, `.spec.ts`), `password-recovery/password-recovery.ts` (+ `.html`, `.spec.ts`), `new-password/new-password.ts` (+ `.html`, `.spec.ts`)
- Modify: `src/app/features/home/home.html` (+ `home.spec.ts`), `src/styles.css` (agregar `loading` a `include`)

**Interfaces:**
- Consumes: `AuthService.signIn/requestPasswordReset/changePassword/session/signOutNotice`, `Router`, query param `returnUrl`.
- Comportamiento:
  - **Login:** conservar el diseño actual y conectarle la lógica.
    - Campos `email` (required, email) y `password` (required).
    - El botón **conserva el texto "Iniciar sesión"**, pasa a `type="submit"` y, mientras envía, se deshabilita y muestra `loading loading-spinner` (`aria-hidden="true"`).
    - "¿Olvidaste tu contraseña?" pasa de botón a enlace hacia `/recuperar-contrasena`.
    - El botón del ojo alterna la visibilidad y su `aria-label` (`Mostrar contraseña` / `Ocultar contraseña`).
    - Quitar la casilla "Recordarme": la sesión siempre se conserva hasta cerrarla.
    - Quitar `role="alert"` del aviso informativo fijo; ese rol queda solo para errores (`alert alert-error`).
    - `signOutNotice()` se muestra arriba si no está vacío.
    - Éxito → navega a `returnUrl` (solo si empieza con `/` y no con `//` ni `/\`) o a `/inicio`.
  - **PasswordRecovery:** campo `email`; al enviar muestra el mensaje neutro de Global Constraints. Solo un error de red o de límite muestra otro mensaje. Enlace para volver al login.
  - **NewPassword:** si no hay `session()` o el fragmento trae `error_code=otp_expired`, muestra `El enlace venció o ya fue usado.` y un enlace a `/recuperar-contrasena`. Si no, campos `password` (minLength 8) y `confirmation` (`Las contraseñas no coinciden`); éxito → `/inicio`.
  - **Portada:** los dos enlaces "Ingresar a mi cuenta (Socios / Lecturadores)" pasan a `Ingresar (personal autorizado)`, porque los socios todavía no tienen acceso.
  - PasswordRecovery y NewPassword siguen el estilo del login e incluyen `<app-theme-picker />`.
  - Accesibilidad: un `<h1>` por pantalla, `<label for>` en cada campo, clase `input` (más `input-error` si es inválido), errores en `<p class="text-error">` vinculados con `aria-describedby` y `aria-invalid`, foco al primer campo inválido al enviar y foco al error del servidor.
- [ ] **Step 1: Tests que fallan:**
  - Login: enviar vacío no llama `signIn` y muestra `El correo es obligatorio`; credenciales válidas llaman `signIn('a@b.com','12345678')` y navegan a `/usuarios` con `returnUrl=/usuarios`; `returnUrl=//malicious.com` navega a `/inicio`; un error muestra su texto en `[role=alert]`; doble clic llama `signIn` una sola vez; el ojo alterna el tipo del campo; no existe `#remember`; el botón dice `Iniciar sesión`.
  - Actualizar en `login.spec.ts` las pruebas que esperan "Recordarme", botones sin función y `role="alert"` en el aviso fijo.
  - PasswordRecovery: tras enviar muestra el mensaje neutro exacto.
  - NewPassword: sin sesión muestra `El enlace venció o ya fue usado.` *(Review Focus 1)*; con sesión, contraseñas distintas muestran `Las contraseñas no coinciden` y no llaman `changePassword`; con `abc` muestra `Mínimo 8 caracteres`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar con Signal Forms (`form`, `FormField`, `submit`, `required`, `email`, `minLength`, `validate`).
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual con el backend local: iniciar sesión, recuperar la contraseña y abrir el enlace de la bandeja local → Expected: define la contraseña y entra a `/inicio`. Revisar las tres pantallas con axe.
- [ ] **Step 5:** Commit `feat(auth): add login, password recovery and new password screens`.

---

### Task 7: Lista, alta y edición de usuarios

**Files:**
- Complete: `src/app/features/users/users.routes.ts`, `users.models.ts`, `users.service.ts` (+ `.spec.ts`), `user-list/user-list.ts` (+ `.html`, `.spec.ts`), `user-form/user-form.ts` (+ `.html`, `.spec.ts`)
- Modify: `src/styles.css` (agregar `table`, `badge` y `select` a `include`)

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`, `translateDataError`, `ROLE_LABELS`, `AuthService.profile`, Task 4, `list_users()` y `supabase.functions.invoke('admin-users', { body })`.
- Produces (`UserListItem`, `NewUser` y `OperationResult` ya existen):
  ```ts
  // users.service.ts (@Service())
  list(): Promise<OperationResult<UserListItem[]>>;
  invite(user: NewUser): Promise<OperationResult<string>>;
  update(id: string, changes: { fullName: string; role: RoleCode }): Promise<OperationResult>;
  deactivate(id: string): Promise<OperationResult>;  reactivate(id: string): Promise<OperationResult>;
  resendInvitation(id: string): Promise<OperationResult>;  sendPasswordReset(id: string): Promise<OperationResult>;
  ```
  Rutas: `''` → `UserList`, `nuevo` → `UserForm`, `:id/editar` → `UserForm`, `:id/permisos` → `UserPermissions` (se completa en Task 8).
- Comportamiento:
  - **Errores de la función:** en respuestas 4xx/5xx, `invoke` devuelve un `FunctionsHttpError` cuyo cuerpo se lee con `await error.context.json()`; de ahí sale `message`. Si no se puede leer, usar el mensaje genérico.
  - **Lista:** `<table class="table">` dentro de `overflow-x-auto`, con Nombre, Correo, Rol, Estado (`Activo` / `Inactivo` / `Invitación pendiente` como `badge` con texto) y menú de acciones por fila (`@angular/aria/menu`, apariencia `menu`, panel con el overlay de CDK): Editar, Permisos (oculto para super admin), Reenviar invitación (solo pendientes), Enviar restablecimiento, Desactivar/Reactivar (con `ConfirmDialog`; oculto en la propia cuenta). El resultado de cada acción se muestra con `NotificationsService`. Incluye estados de carga, error con "Reintentar" y botón "Invitar usuario".
  - **Formulario:** crear = nombre (required), correo (required, email) y rol (`<select class="select">` nativo con los tres roles); editar = nombre y rol, con el correo de solo lectura y el rol deshabilitado en la propia cuenta. Al invitar: `Invitación enviada a {correo}`.
- [ ] **Step 1: Tests que fallan:**
  - `invite` con un error cuyo `context.json()` devuelve `{ error: 'email_exists', message: 'Ya existe un usuario con ese correo' }` → `{ ok: false, message: 'Ya existe un usuario con ese correo' }`. *(Review Focus 4)*
  - `update` que devuelve 0 filas → `No tienes permiso para realizar esta acción.`; con error `42501` → el mismo mensaje. *(Review Focus 3)*
  - Lista: un pendiente muestra `Invitación pendiente` y `Reenviar invitación`; un super admin no muestra `Permisos`; la propia cuenta no muestra `Desactivar`; cancelar no desactiva y confirmar llama `deactivate(id)` una vez.
  - Formulario: correo inválido no llama `invite`; el select ofrece los tres roles; una invitación exitosa navega a `/usuarios` y muestra `Invitación enviada a a@b.com`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual con `supabase functions serve` activo: invitar a un cajero; abrir la invitación e intentar ir a `/inicio` sin crear contraseña (debe volver a `/nueva-contrasena`); crearla y entrar; confirmar que no ve "Usuarios" ni puede abrir `/usuarios`; desactivarlo como super admin y confirmar que, al volver a su pestaña, sale al login con `Tu cuenta fue desactivada`.
- [ ] **Step 5:** Commit `feat(users): add user list, invitations and editing`.

---

### Task 8: Permisos por usuario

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
- Comportamiento: lista agrupada por `module`, con `moduleLabel` como título; cada permiso con un `<fieldset>` cuya `<legend>` es la descripción y tres radios nativos (`join` con `join-item btn`): `Según rol`, `Conceder`, `Revocar`, y el estado efectivo (`Tiene el permiso` / `No tiene el permiso`). Si falla el guardado, la opción vuelve a su valor anterior y se muestra el error. Sin permisos asignables: `No hay permisos ajustables todavía. Se agregarán con cada módulo.`
- [ ] **Step 1: Tests que fallan:**
  - `setPermission(u, 3, 'revoke')` llama `upsert` con `{ user_id: u, permission_id: 3, type: 'revoke' }`; `'none'` llama `delete` con `user_id = u` y `permission_id = 3`, y 0 filas devueltas → `No tienes permiso para realizar esta acción.` *(Review Focus 3)*
  - `permissionsFor` calcula `effective`: `inheritedFromRole = true` con `revoke` ⇒ false; `inheritedFromRole = false` con `grant` ⇒ true.
  - Pantalla: sin permisos asignables muestra el texto exacto; elegir `Revocar` llama `setPermission(id, permissionId, 'revoke')`; un error restaura la opción anterior.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(users): add per-user permission adjustments`.

---

### Task 9: Documentación y verificación final

**Files:**
- Modify: `README.md`, `docs/pendientes.md`, `src/environments/environment.ts` (los valores reales los completa el usuario)

**Interfaces:** ninguna nueva.

- [ ] **Step 1:** Completar en `README.md` (en español): `npm start`, `npm test` y cómo completar `environment.ts` con URL y publishable key (Project Settings → API). Marcar en `docs/pendientes.md` el menú completo de temas.
- [ ] **Step 2:** Verificar con el backend local: `npm start` e iniciar sesión con el super admin local → Expected: entra a `/inicio`. Revisar con axe el Shell, la lista, el formulario y los permisos.
- [ ] **Step 3:** Commit `docs: add frontend setup guide`.
