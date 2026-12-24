# Autenticación (frontend: Angular) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantallas de login, recuperación y nueva contraseña, rutas protegidas, layout interno y gestión de usuarios para el super administrador.

**Architecture:** Angular 22 (standalone, signals, zoneless) consume la sesión y los permisos efectivos vía `supabase-js`, y los usa solo para mostrar/ocultar rutas y elementos. La seguridad real la aplica el backend con RLS.

**Tech Stack:** Angular 22, DaisyUI 5 + Tailwind CSS 4, Angular Aria + Angular CDK, `@supabase/supabase-js` v2, Vitest (`ng test`).

**Spec:** `docs/superpowers/specs/2026-12-05-autenticacion-design.md`

**Plan relacionado:** `docs/superpowers/plans/2026-12-05-autenticacion-backend.md`. Las pruebas automáticas usan un Supabase simulado y no requieren el backend; las pruebas manuales (Task 5, 6 y 7) requieren ese plan terminado y el stack local encendido.

## Correcciones pendientes (resolver antes de ejecutar)

- [ ] **Task 3:** no consultar Supabase dentro del callback de `onAuthStateChange` (puede bloquear la sesión); hacerlo después. `iniciarSesion` debe esperar perfil y permisos antes de que se navegue.
- [ ] **Task 2 y 3:** una falla de red no debe borrar los permisos ya cargados ni impedir que abra la app.
- [ ] **Todas:** usar los nombres en inglés que ya existen en `src/app` (`permissions.service.ts`, `has-permission.directive.ts`, `users/`…) y completar esos archivos en vez de crear duplicados.
- [ ] **Decisión del usuario:** ¿la portada pública sigue en `/`, con `/inicio` como panel interno? (Task 4)
- [ ] **Decisión del usuario:** ¿se quita "Recordarme" del login o se implementa? (Task 5)
- [ ] **Decisión del usuario:** ¿se agrega ahora el rol de lector? Afecta `CodigoRol` (Task 1) y el formulario de usuario (Task 6).

## Global Constraints

- Angular: standalone sin `standalone: true`; sin `changeDetection` explícito; `input()/output()/model()`; `inject()`; `@Service()` para singletons; control flow nativo; sin `ngClass`/`ngStyle`/`CommonModule`; rutas lazy (`loadChildren`/`loadComponent`). Ver `CLAUDE.md`.
- Formularios con Signal Forms (`@angular/forms/signals`); modelos sin `null`/`undefined` (usar `''`, `0`, `[]`).
- UI con **DaisyUI** (requerimiento del cliente); **no instalar Angular Material**. Todo texto de interfaz en español.
  - DaisyUI y Tailwind definen la apariencia; el comportamiento interactivo (menús, diálogos, foco) lo dan elementos nativos, Angular Aria y Angular CDK. No usar los mecanismos de apertura de DaisyUI (`dropdown`, `modal-toggle`, `drawer-toggle`).
  - Reutilizar primero componentes DaisyUI, luego utilidades Tailwind; CSS propio solo si ninguno alcanza. Colores siempre desde los tokens del tema (`primary`, `base-100`, `error`…), nunca valores fijos.
  - `src/styles.css` carga solo los componentes DaisyUI listados en `include`: agregar ahí cada componente nuevo, o sus clases no tendrán estilo.
  - Si el skill `aquacoop-ui` contradice estas reglas (menciona Angular Material), prevalecen estas reglas.
- Accesibilidad: AXE sin errores, WCAG AA (foco al primer error, `aria-describedby`, contraste, foco visible).
- La clave secreta / `service_role` nunca aparece en `src/`; solo se usan la URL y la publishable key.
- Códigos de rol: `super_admin`, `cajero`. Nombres: `Super administrador`, `Administrador (Cajero)`.
- Formato de permisos: `modulo.accion`. Catálogo inicial: `usuarios.gestionar` (`asignable = false`).
- Contraseña mínima: 8 caracteres, validada en el formulario.
- Mensaje de recuperación siempre neutro: `Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.`
- Los usuarios no se borran: se desactivan (`perfiles.activo = false` + ban en Auth).
- Commits: mensajes en español con prefijo convencional, terminando en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Contrato con el backend

Definido en el plan de backend; aquí solo se consume.

| Pieza | Se usa en |
|---|---|
| `mis_permisos()` | Task 2 |
| Tabla `perfiles` con `roles(codigo)` | Task 3 y 6 |
| Código `42501` cuando RLS rechaza una escritura | Task 3 y 6 |
| Enlaces de correo hacia `/nueva-contrasena` | Task 5 |
| `listar_usuarios()`, tablas `roles`, `permisos`, `rol_permisos` y `usuario_permisos` | Task 6 |
| Edge Function `admin-usuarios` | Task 6 |

## Review Focus

1. **Enlace de invitación/recuperación vencido o ya usado** → `/nueva-contrasena` muestra "El enlace venció o ya fue usado" con enlace a `/recuperar-contrasena`, no un formulario que falla al enviar. (Test en Task 5.)
2. **Usuario desactivado con sesión abierta** → en la siguiente recarga de permisos (foco de pestaña / refresh de token) la app detecta `perfil.activo = false`, cierra sesión y muestra "Tu cuenta fue desactivada". (Test en Task 3.)
3. **Permiso revocado mientras el cajero tiene la pantalla abierta** → la escritura falla por RLS (código Postgres `42501`) y se muestra "No tienes permiso para realizar esta acción", no un error genérico. (Test en Task 3, `traducirErrorDatos`.)
4. **Invitar un correo ya registrado** → cuando la Edge Function responde 409, la UI muestra "Ya existe un usuario con ese correo". (Test en Task 6.)
5. **Recargar la página en una ruta protegida profunda** (p. ej. `/usuarios`) → no hay redirección a `/login`; el inicializador espera la sesión. Y si no hay sesión, tras el login se vuelve a la URL original (`?volver=/usuarios`). (Tests en Task 4.)

---

## Estructura de archivos

```
src/
  environments/environment.ts, environment.development.ts   (Task 1)
  app/
    core/supabase/supabase.client.ts (+ .spec.ts)            (Task 1)
    core/auth/auth.models.ts                                 (Task 1)
    core/auth/auth-errores.ts (+ .spec.ts)                   (Task 3)
    core/auth/auth.service.ts (+ .spec.ts)                   (Task 3)
    core/auth/permisos.service.ts (+ .spec.ts)               (Task 2)
    shared/directives/si-permiso.directive.ts (+ .spec.ts)   (Task 2)
    core/auth/auth.guards.ts (+ .spec.ts)                    (Task 4)
    core/layout/shell.ts, nav-menu.ts (+ .spec.ts)           (Task 4)
    shared/components/notifications/{notifications.service.ts, notifications.ts} (+ .spec.ts)  (Task 6)
    shared/components/confirm-dialog/confirm-dialog.ts (+ .spec.ts)  (Task 6)
    features/inicio/inicio.ts                                (Task 4)
    features/no-encontrado/no-encontrado.ts                  (Task 4)
    features/auth/{auth.routes.ts, login/, recuperar-contrasena/, nueva-contrasena/}  (Task 5)
    features/usuarios/{usuarios.routes.ts, usuarios.service.ts, lista-usuarios/, formulario-usuario/, permisos-usuario/}  (Task 6)
    app.routes.ts, app.config.ts      (Task 1, Task 3, Task 4)
README.md                             (Task 7)
```

---

### Task 1: Base Angular: dependencias, entornos y cliente Supabase

**Files:**
- Create: `src/environments/environment.ts`, `src/environments/environment.development.ts` (vía `ng g environments`), `src/app/core/supabase/supabase.client.ts`, `supabase.client.spec.ts`, `src/app/core/auth/auth.models.ts`
- Modify: `package.json` (`@supabase/supabase-js`; DaisyUI, Angular Aria y Angular CDK ya están instalados), `src/app/app.config.ts`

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
  `environment.development.ts` usa la URL y publishable key locales de `supabase start` (son públicas, valores fijos del stack local); `environment.ts` deja placeholders `'https://TU-PROYECTO.supabase.co'` / `'TU-PUBLISHABLE-KEY'` que se completan en Task 7.
- [ ] **Step 1: Test que falla** — `supabase.client.spec.ts`: con `TestBed.configureTestingModule({ providers: [provideSupabase()] })`, `TestBed.inject(SUPABASE_CLIENT)` es una instancia con `auth.getSession` definido, y dos `inject` devuelven la misma instancia.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL (módulo no existe).
- [ ] **Step 3:** Implementar; agregar `provideSupabase()` a `app.config.ts`.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS y build sin errores.
- [ ] **Step 5:** Commit `feat(core): cliente supabase y entornos`.

---

### Task 2: PermisosService y directiva `siPermiso`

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

### Task 3: AuthService, errores y arranque

**Files:**
- Create: `src/app/core/auth/auth-errores.ts`, `auth-errores.spec.ts`, `auth.service.ts`, `auth.service.spec.ts`
- Modify: `src/app/app.config.ts` (`provideAppInitializer(() => inject(AuthService).inicializar())`)

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`, modelos (Task 1); `PermisosService.cargar()/limpiar()` (Task 2).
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

### Task 4: Guards, rutas y layout

**Files:**
- Create: `src/app/core/auth/auth.guards.ts`, `auth.guards.spec.ts`, `src/app/core/layout/shell.ts` (+ `.spec.ts`), `src/app/core/layout/nav-menu.ts` (+ `.spec.ts`), `src/app/features/inicio/inicio.ts`, `src/app/features/no-encontrado/no-encontrado.ts`
- Modify: `src/app/app.routes.ts`, `src/styles.css` (agregar `navbar` a `include`)

**Interfaces:**
- Consumes: `AuthService.autenticado`, `AuthService.cerrarSesion`, `AuthService.perfil`, `PermisosService.puedeTodos`, directiva `siPermiso`.
- Produces:
  ```ts
  export const autenticadoGuard: CanMatchFn; // false → UrlTree '/login?volver=<url intentada>'
  export const invitadoGuard: CanMatchFn;    // autenticado → UrlTree '/inicio'
  export const permisoGuard: CanMatchFn;     // lee route.data['permisos'] as CodigoPermiso[]; falta alguno → UrlTree '/inicio'
  ```
  Rutas (spec §9): `''` → `inicio`; `login`, `recuperar-contrasena` con `invitadoGuard` y `loadChildren` de `features/auth/auth.routes`; `nueva-contrasena` sin guard (mismo archivo de rutas, Task 5); Shell (`loadComponent`) con `canMatch: [autenticadoGuard]` y children `inicio` (`loadComponent`) y `usuarios` (`canMatch: [permisoGuard]`, `data: { permisos: ['usuarios.gestionar'] }`, `loadChildren`); `'**'` → `NoEncontrado`. Hasta que exista Task 5 y Task 6, apuntar `loadChildren` a archivos de rutas con `export const routes: Routes = []`.
  NavMenu: `<nav aria-label="Principal">` con lista `menu` de DaisyUI; enlaces filtrados por `*siPermiso` (`Inicio`; `Usuarios` → `usuarios.gestionar`); el enlace activo usa `routerLinkActive="menu-active"` y `ariaCurrentWhenActive="page"`.
  Shell: `<header class="navbar">` con nombre del usuario y botón "Cerrar sesión"; en escritorio (`lg:`) NavMenu fijo al costado; en pantallas pequeñas, botón "Abrir menú" que muestra el mismo NavMenu en un `Dialog` de `@angular/cdk/dialog` (atrapa el foco, cierra con Escape y al navegar, y devuelve el foco al botón); `<router-outlet />` dentro de `<main id="contenido">`; enlace "Saltar al contenido" como primer elemento enfocable.
- [ ] **Step 1: Tests que fallan** (`TestBed.runInInjectionContext` con servicios falsos y `Router`):
  - `autenticadoGuard` sin sesión, segmentos `['usuarios']` → `UrlTree` serializado `/login?volver=%2Fusuarios`. *(Review Focus 5)*
  - `autenticadoGuard` autenticado → `true`.
  - `invitadoGuard` autenticado → `/inicio`.
  - `permisoGuard` con `data.permisos = ['usuarios.gestionar']` y permisos vacíos → `/inicio`; con el permiso → `true`.
  - Router test (`RouterTestingHarness`, inicializador simulado con sesión válida): `navigateByUrl('/usuarios')` termina en `/usuarios`, no en `/login`. *(Review Focus 5)*
  - NavMenu: sin permisos muestra solo `Inicio`; con `usuarios.gestionar` muestra también `Usuarios`.
  - Shell: "Cerrar sesión" llama `cerrarSesion`; "Abrir menú" abre el diálogo con NavMenu y una navegación lo cierra.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar guards, rutas, Shell, Inicio (título "Bienvenido, {nombre}") y NoEncontrado.
- [ ] **Step 4:** `npm test -- --watch=false` y `npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): guards, rutas protegidas y layout principal`.

---

### Task 5: Pantallas de login, recuperación y nueva contraseña

**Files:**
- Create: `src/app/features/auth/auth.routes.ts`, `login/login.ts` (+ `.spec.ts`), `recuperar-contrasena/recuperar-contrasena.ts` (+ `.spec.ts`), `nueva-contrasena/nueva-contrasena.ts` (+ `.spec.ts`) — templates en archivos separados si superan ~40 líneas.
- Modify: `src/styles.css` (agregar `loading` a `include`). El diseño del login ya existe con DaisyUI: conservarlo y conectarle la lógica.

**Interfaces:**
- Consumes: `AuthService.iniciarSesion/solicitarRecuperacion/cambiarContrasena/modoRecuperacion/sesion/avisoSalida`, `Router`, query param `volver`.
- Produces: rutas `login`, `recuperar-contrasena`, `nueva-contrasena`. (Las dos primeras quedan bajo `invitadoGuard` desde `app.routes.ts`; `nueva-contrasena` no.)
- Comportamiento:
  - **Login:** campos `correo` (required, email) y `contrasena` (required); botón "Ingresar" deshabilitado y con `loading loading-spinner` (`aria-hidden="true"`) mientras envía; error en un `alert alert-error` con `role="alert"`; si `avisoSalida()` no vacío, se muestra arriba; éxito → navega a `volver` (solo si empieza con `/` y no con `//`) o `/inicio`; enlace "¿Olvidaste tu contraseña?".
  - **Recuperar:** campo `correo`; tras enviar muestra siempre el mensaje neutro de Global Constraints.
  - **Nueva contraseña:** si no hay `sesion()` ni `modoRecuperacion()` → muestra `El enlace venció o ya fue usado.` + enlace a `/recuperar-contrasena` en lugar del formulario; si hay, campos `contrasena` (minLength 8) y `confirmacion` (debe coincidir: `Las contraseñas no coinciden`); éxito → `/inicio`. Si la URL trae `error_code=otp_expired` en el hash, también muestra el mensaje de enlace vencido.
  - Accesibilidad: `<h1>` por pantalla, `<label for>` en cada campo, clase `input` (más `input-error` si es inválido), errores en `<p class="text-error">` vinculados con `aria-describedby` y `aria-invalid` en el campo, foco al primer campo inválido al enviar, foco al mensaje de error de servidor.
- [ ] **Step 1: Tests que fallan:**
  - Login: enviar vacío no llama `iniciarSesion` y muestra `El correo es obligatorio`; credenciales válidas llama `iniciarSesion('a@b.com','12345678')` y navega a `/usuarios` cuando `volver=/usuarios`; `volver=//malicioso.com` navega a `/inicio`; respuesta `{ok:false, mensaje:'Correo o contraseña incorrectos'}` muestra el texto en `[role=alert]`; doble clic en "Ingresar" llama `iniciarSesion` una sola vez.
  - Recuperar: tras enviar muestra el mensaje neutro exacto.
  - Nueva contraseña: sin sesión ni modo recuperación muestra `El enlace venció o ya fue usado.` *(Review Focus 1)*; con sesión, contraseñas distintas muestra `Las contraseñas no coinciden` y no llama `cambiarContrasena`; con `abc` muestra `Mínimo 8 caracteres`.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar con Signal Forms (`form`, `FormField`, `submit`, `required`, `email`, `minLength`, `validate`).
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual con `npm start` + `npm run db:start`: login con el super admin semilla local, recuperar contraseña y abrir el enlace desde Mailpit → Expected: define contraseña y entra a `/inicio`.
- [ ] **Step 5:** Commit `feat(auth): pantallas de login, recuperación y nueva contraseña`.

---

### Task 6: Gestión de usuarios (super administrador)

**Files:**
- Create: `src/app/features/usuarios/usuarios.routes.ts`, `usuarios.service.ts` (+ `.spec.ts`), `usuarios.models.ts`, `lista-usuarios/lista-usuarios.ts` (+ `.spec.ts`), `formulario-usuario/formulario-usuario.ts` (+ `.spec.ts`), `permisos-usuario/permisos-usuario.ts` (+ `.spec.ts`), `src/app/shared/components/notifications/notifications.service.ts` y `notifications.ts` (+ `.spec.ts`), `src/app/shared/components/confirm-dialog/confirm-dialog.ts` (+ `.spec.ts`)
- Modify: `src/styles.css` (agregar `table`, `badge`, `select`, `fieldset`, `join` y `toast` a `include`), `src/app/core/layout/shell.ts` (colocar `<app-notifications />`)

**Interfaces:**
- Consumes: `SUPABASE_CLIENT`, `traducirErrorDatos`, contrato HTTP de `admin-usuarios` (plan de backend, tarea 4) (`supabase.functions.invoke('admin-usuarios', { body })`), `listar_usuarios()` (plan de backend, tarea 2).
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
  ```ts
  // notifications.service.ts (@Service())
  readonly messages: Signal<readonly { id: number; text: string; type: 'success' | 'error' }[]>;
  show(text: string, type?: 'success' | 'error'): void;  dismiss(id: number): void;
  // confirm-dialog.ts — se abre con Dialog de @angular/cdk/dialog; cierra con true (confirmar) o false (cancelar)
  interface ConfirmDialogData { title: string; message: string; confirmLabel: string; }
  ```
  Rutas: `''` → `ListaUsuarios`, `nuevo` → `FormularioUsuario`, `:id/editar` → `FormularioUsuario`, `:id/permisos` → `PermisosUsuario`.
- Comportamiento:
  - **Lista:** `<table class="table">` dentro de un contenedor `overflow-x-auto`, con Nombre, Correo, Rol, Estado (`Activo` / `Inactivo` / `Invitación pendiente` como `badge` con texto, no solo color) y menú de acciones por fila (`@angular/aria/menu`, apariencia `menu`, panel con el overlay de CDK): Editar, Permisos (oculto para super admin), Reenviar invitación (solo pendientes), Enviar restablecimiento, Desactivar/Reactivar (con `ConfirmDialog`: `Dialog` de CDK con apariencia `card bg-base-100` (no `modal-box`: DaisyUI la deja invisible fuera de su propio `modal`), título enlazado por `aria-labelledby` y foco inicial en "Cancelar"). Resultado de cada acción con `NotificationsService`.
  - **Notificaciones:** `<app-notifications />` muestra los mensajes con `toast` + `alert` en una región `role="status"` presente desde el inicio. Los de éxito se cierran solos a los 5 segundos; los de error permanecen hasta que el usuario los cierra. No mueven el foco.
  - **Formulario:** crear = nombre (required), correo (required, email), rol (`<select class="select">` nativo); editar = nombre y rol (correo de solo lectura). Mensaje de éxito al invitar: `Invitación enviada a {correo}`.
  - **Permisos:** lista agrupada por `modulo`; cada permiso con un `<fieldset>` cuya `<legend>` es la descripción del permiso y tres radios nativos (`join` con `join-item btn`): `Según rol`, `Conceder`, `Revocar`, y el estado efectivo (`Tiene el permiso` / `No tiene el permiso`). Si no hay permisos asignables, muestra `No hay permisos ajustables todavía. Se agregarán con cada módulo.`
- [ ] **Step 1: Tests que fallan:**
  - Service: `invitar` cuando `functions.invoke` devuelve error con body `{ error: 'correo_existente', mensaje: 'Ya existe un usuario con ese correo' }` → `{ ok: false, mensaje: 'Ya existe un usuario con ese correo' }`. *(Review Focus 4)*
  - Service: `ajustarPermiso(u, 3, 'ninguno')` llama `delete` con `usuario_id = u` y `permiso_id = 3`; `'revocar'` llama `upsert` con `{ usuario_id: u, permiso_id: 3, tipo: 'revocar' }`.
  - Service: error de Postgres `42501` en `actualizar` → mensaje `No tienes permiso para realizar esta acción.` *(Review Focus 3)*
  - Service: `permisosDe` calcula `efectivo`: `delRol=true, ajuste='revocar'` ⇒ false; `delRol=false, ajuste='conceder'` ⇒ true.
  - Lista: un usuario con `invitacionPendiente` muestra `Invitación pendiente` y la acción `Reenviar invitación`; un super admin no muestra la acción `Permisos`.
  - Formulario: enviar con correo inválido no llama `invitar`; invitación exitosa navega a `/usuarios` y muestra `Invitación enviada a a@b.com`.
  - Permisos: sin permisos asignables muestra el texto vacío exacto; elegir la opción `Revocar` llama `ajustarPermiso(id, permisoId, 'revocar')`.
  - ConfirmDialog: "Cancelar" y Escape no ejecutan la desactivación; confirmar llama `desactivar(id)` una vez.
  - Notificaciones: un mensaje de éxito desaparece a los 5 segundos; uno de error sigue visible hasta cerrarlo.
- [ ] **Step 2:** `npm test -- --watch=false` → Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test -- --watch=false` → PASS. Prueba manual local (con `supabase functions serve` activo): invitar un cajero, abrir la invitación en Mailpit, definir contraseña, entrar como cajero y confirmar que no ve "Usuarios" ni puede abrir `/usuarios`; desactivarlo como super admin y confirmar que al volver a la pestaña del cajero se cierra su sesión con `Tu cuenta fue desactivada`.
- [ ] **Step 5:** Commit `feat(usuarios): gestión de usuarios, invitaciones y ajustes de permisos`.

---

### Task 7: Documentación y verificación final

**Files:**
- Modify: `README.md`, `src/environments/environment.ts` (valores reales del proyecto hospedado los completa el usuario)

**Interfaces:** ninguna nueva.

- [ ] **Step 1:** Completar en `README.md` (en español): `npm start` en desarrollo local, `npm test` en pruebas, y cómo completar `environment.ts` con URL y publishable key (Project Settings → API).
- [ ] **Step 2:** Verificar con el backend local encendido: `npm start` e iniciar sesión con el super admin semilla. Expected: login exitoso en `http://localhost:4200`.
- [ ] **Step 3:** Commit `docs: configuración y uso del frontend`.
