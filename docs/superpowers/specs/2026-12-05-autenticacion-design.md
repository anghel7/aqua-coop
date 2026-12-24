# Diseño: Autenticación, roles y permisos — AquaCoop

Fecha: 2026-12-05
Estado: borrador para aprobación

## 1. Intención

AquaCoop es el sistema web de agua potable de la OTB (Angular 22 + Supabase). Antes de construir
cualquier módulo de negocio (cobros, lecturas, etc.) se necesita la base de autenticación y
autorización, porque todos los módulos dependerán de ella.

El sistema maneja dinero de la OTB: lo que un usuario no debe hacer tiene que estar bloqueado en la
base de datos, no solo oculto en la interfaz.

## 2. Objetivos

- Inicio de sesión con correo y contraseña sobre Supabase Auth.
- Dos roles iniciales:
  - **Super administrador**: puede hacer todo.
  - **Administrador (Cajero)**: permisos limitados; principalmente llena formularios.
- Cada rol trae un paquete de permisos por defecto. El super administrador puede, **por usuario**,
  **revocar** permisos que su rol le daría o **conceder** permisos extra.
- La revocación de un permiso es efectiva **de inmediato** en la base de datos.
- El super administrador gestiona usuarios: crear, editar rol, activar/desactivar, ajustar permisos.
- Arquitectura de carpetas y patrones en Angular que los módulos futuros reutilicen.

## 3. No-objetivos (por ahora)

- Acceso de socios al sistema (se podrá agregar como un rol más sin rehacer el modelo).
- Registro público / auto-registro.
- Login social (Google, etc.), login por teléfono o CI.
- MFA / doble factor.
- Bitácora de auditoría de cambios de permisos (recomendada a futuro; ver §10).
- SSR (el proyecto no lo usa).

## 4. Anti-objetivos (sería un fracaso aunque "funcione")

- Que la seguridad dependa de guards o de ocultar botones en Angular.
- Que la clave secreta (`service_role` / secret key) de Supabase llegue al frontend.
- Que un cajero pueda modificar sus propios permisos, su rol o los de otros.
- Que el sistema pueda quedar sin ningún super administrador activo.

## 5. Restricciones

- Angular 22, standalone, zoneless/OnPush por defecto, signals, `inject()`, control flow nativo,
  Signal Forms para formularios nuevos, rutas lazy (ver `CLAUDE.md`).
- UI con **DaisyUI 5 + Tailwind CSS 4** para la apariencia y **Angular Aria + Angular CDK** para el
  comportamiento interactivo y accesible; todos ya están instalados. **Decisión (2026-12-24):**
  DaisyUI reemplaza a Angular Material, previsto originalmente, por requerimiento del cliente.
  Los colores salen de los tokens del tema; CSS propio solo si DaisyUI y Tailwind no alcanzan.
- Accesibilidad: AXE sin errores, WCAG AA (foco, contraste, ARIA) en login y gestión de usuarios.
- Tests con Vitest (ya configurado).
- Idioma de la interfaz: español.
- **Entorno Supabase:** existe un proyecto hospedado en blanco (del usuario). Docker 27 está
  instalado en la máquina de desarrollo. **Decisión (del diseñador):** desarrollo local con Supabase
  CLI (como `devDependency`) + Docker: migraciones, seed y pruebas SQL (pgTAP) contra la base local
  con `supabase db reset`; luego `supabase link` + `supabase db push` y `supabase functions deploy`
  al proyecto hospedado. `environment.development.ts` apunta al stack local y `environment.ts` al
  hospedado.

## 6. Enfoques considerados

| Enfoque | Descripción | Ventaja | Desventaja |
|---|---|---|---|
| **A. Permisos en tablas, verificación por consulta** (elegido) | Tablas de roles/permisos/ajustes; función SQL `tiene_permiso()` usada por RLS; Angular carga la lista de permisos efectivos | Revocación inmediata; una sola fuente de verdad | Una búsqueda extra por consulta protegida (despreciable a escala OTB) |
| B. Permisos en el JWT (Custom Access Token Hook) | Mismas tablas, permisos copiados al token al iniciar sesión | Verificación sin consultas | Revocación demora hasta que se renueva el token (~1 h) |
| C. Roles fijos con permisos en código | Sin tablas de permisos | Lo más simple | No permite ajustes por usuario: descartado |

**Elegido: A**, porque la revocación debe ser inmediata en un sistema que maneja dinero. B puede
sumarse encima en el futuro si el rendimiento lo exigiera.

## 7. Modelo de datos (Supabase / Postgres)

Esquema `public`, migraciones versionadas con Supabase CLI en `supabase/migrations/`.

```
roles
  id            smallint PK
  codigo        text UNIQUE   -- 'super_admin', 'cajero'
  nombre        text          -- 'Super administrador', 'Administrador (Cajero)'

permisos
  id            smallint PK
  codigo        text UNIQUE   -- formato 'modulo.accion', p. ej. 'usuarios.gestionar'
  descripcion   text
  modulo        text          -- para agrupar en la UI
  asignable     boolean NOT NULL DEFAULT true  -- false = no se puede conceder por usuario

rol_permisos                   -- permisos por defecto de cada rol
  rol_id        FK roles
  permiso_id    FK permisos
  PK (rol_id, permiso_id)

perfiles                       -- 1:1 con auth.users
  id            uuid PK FK auth.users ON DELETE CASCADE
  nombre_completo text NOT NULL
  rol_id        FK roles NOT NULL
  activo        boolean NOT NULL DEFAULT true
  creado_en     timestamptz DEFAULT now()
  actualizado_en timestamptz

usuario_permisos               -- ajustes por usuario
  usuario_id    FK perfiles ON DELETE CASCADE
  permiso_id    FK permisos
  tipo          text CHECK (tipo IN ('conceder','revocar'))
  PK (usuario_id, permiso_id)  -- un permiso no puede estar concedido y revocado a la vez
```

### Reglas de cálculo

Permisos efectivos de un usuario =
`(permisos de su rol ∪ concedidos) − revocados`, y **vacío si `activo = false`**.

El **super administrador** es un caso especial: `tiene_permiso()` devuelve `true` para cualquier
permiso si el usuario es `super_admin` activo. A un super administrador no se le aplican ajustes
(la UI no los ofrece y un trigger/constraint lo impide).

### Funciones SQL (`SECURITY DEFINER`, `search_path` fijado)

- `tiene_permiso(p_codigo text) returns boolean` — para el usuario `auth.uid()`. Usada en políticas RLS.
- `es_super_admin() returns boolean`.
- `mis_permisos() returns text[]` — RPC que Angular llama para obtener los permisos efectivos
  (para super admin devuelve todos los códigos existentes).

### Políticas RLS

- RLS activado en **todas** las tablas.
- `roles`, `permisos`, `rol_permisos`: lectura para autenticados; escritura nadie desde el cliente
  (se cambian solo por migración).
- `perfiles`: cada usuario lee su propio perfil; el super administrador lee y edita todos.
  Un usuario **no** puede cambiar su propio `rol_id` ni `activo`.
- `usuario_permisos`: lectura del propio usuario; escritura solo del super administrador.
- Tablas de negocio futuras: cada política usa `tiene_permiso('modulo.accion')`.

### Protecciones

- Trigger que impide desactivar o cambiar el rol del **último super administrador activo**.
- Los usuarios no se borran; se desactivan (preserva el historial de quién registró qué cobro).

### Catálogo inicial de permisos

Solo los necesarios para este trabajo:

- `usuarios.gestionar` — crear/editar usuarios, roles y ajustes de permisos.

**Decisión (del diseñador):** la gestión de usuarios es **exclusiva del super administrador y no
delegable**. `permisos` tiene una columna `asignable boolean`; `usuarios.gestionar` es
`asignable = false`, y un trigger impide insertarla en `usuario_permisos`. Las políticas RLS de
`perfiles` y `usuario_permisos` y la Edge Function verifican `es_super_admin()`, no el permiso.
Así se evita toda escalada de privilegios (un usuario delegado asignando `super_admin`, etc.).

Cada módulo de negocio futuro agrega sus permisos por migración (p. ej. `cobros.registrar`,
`lecturas.registrar`) y los asigna a `cajero` en `rol_permisos` según corresponda. El catálogo
concreto de formularios del cajero se define con cada módulo.

## 8. Operaciones privilegiadas: Edge Functions

Crear usuarios en Supabase Auth requiere la clave secreta, que nunca va al frontend. Se implementan
Edge Functions (Deno) en `supabase/functions/`:

- `admin-usuarios` con acciones:
  - **invitar** (crear): `auth.admin.inviteUserByEmail(correo, { redirectTo: <app>/nueva-contrasena })`
    + fila en `perfiles` con nombre y rol. Si falla el perfil, se borra el usuario de Auth.
  - **reenviar invitación**: para usuarios que aún no aceptaron (invitación vencida o perdida).
  - **desactivar / reactivar**: pone `activo` y además banea/desbanea al usuario en Auth para que
    no pueda ni iniciar sesión.
  - **enviar correo de restablecimiento**: el super administrador dispara el correo de recuperación
    para un usuario (equivalente a "olvidé mi contraseña" iniciado por él).

Cada invocación valida el JWT del llamador y verifica `es_super_admin()` antes de usar el cliente
con la clave secreta.

**Decisión (del diseñador):** editar un usuario abarca nombre, rol, activo y ajustes de permisos.
**Cambiar el correo de inicio de sesión queda fuera** de esta etapa (requeriría otra acción de
Auth admin con confirmación); si hace falta, se desactiva la cuenta y se crea otra.

Editar rol y ajustes de permisos **no** necesita Edge Function: se hace con el cliente normal y
está protegido por RLS.

### Primer super administrador (semilla)

Se crea a mano: usuario en el panel de Supabase + `insert` en `perfiles` con rol `super_admin`,
documentado en el README como paso de instalación.

## 9. Arquitectura Angular

### Estructura de carpetas

```
src/
  environments/
    environment.ts               # supabaseUrl, supabasePublishableKey (públicas)
    environment.development.ts
  app/
    core/                        # singletons, se cargan una vez
      supabase/
        supabase.client.ts       # InjectionToken<SupabaseClient> + provider
      auth/
        auth.service.ts          # sesión y usuario (signals), login, logout, reset
        permisos.service.ts      # permisos efectivos (signal<Set<string>>), puede()
        auth.guards.ts           # autenticadoGuard, invitadoGuard, permisoGuard
        auth.models.ts           # tipos Perfil, Rol, CodigoPermiso
      layout/
        shell.ts                 # barra superior + menú lateral filtrado por permisos
    shared/
      directives/
        si-permiso.directive.ts  # *siPermiso="'usuarios.gestionar'"
    features/
      auth/                      # lazy, solo para invitados
        login/
        recuperar-contrasena/
        nueva-contrasena/
        auth.routes.ts
      usuarios/                  # lazy, requiere 'usuarios.gestionar'
        lista-usuarios/
        formulario-usuario/
        permisos-usuario/        # ver rol + conceder/revocar por permiso
        usuarios.service.ts      # llamadas a tablas y a la Edge Function
        usuarios.routes.ts
      inicio/                    # lazy, página tras login (placeholder)
    app.routes.ts
    app.config.ts
supabase/
  migrations/
  functions/admin-usuarios/
  seed.sql                       # roles y permisos iniciales
```

### Piezas principales

- **Cliente Supabase**: `createClient()` una sola vez, expuesto por `InjectionToken` (fácil de
  mockear en tests). Sesión persistida en `localStorage` con auto-refresh (comportamiento por defecto
  de supabase-js).
- **`AuthService`** (`@Service`): signals `sesion`, `usuario`, `perfil`, `cargando`; `computed`
  `autenticado`. Se suscribe a `onAuthStateChange` y lo traduce a signals. Métodos `iniciarSesion`,
  `cerrarSesion`, `solicitarRecuperacion`, `cambiarContrasena`.
- **Arranque**: `provideAppInitializer` espera `getSession()` y la carga de perfil + permisos antes
  de la primera navegación, para que los guards no "parpadeen" ni redirijan mal al recargar.
- **`PermisosService`**: llama a `mis_permisos()` al iniciar sesión y en cada `TOKEN_REFRESHED`;
  expone `puede(codigo): boolean`. También recarga al volver el foco a la pestaña. La UI puede
  quedar desactualizada unos instantes, pero la base de datos siempre rechaza lo no permitido.
- **Guards** (funcionales, `canMatch` para no descargar el chunk lazy si no corresponde):
  - `autenticadoGuard` → si no hay sesión, redirige a `/login` guardando la URL de retorno.
  - `invitadoGuard` → si ya hay sesión, redirige a `/inicio`.
  - `permisoGuard` → lee `data: { permisos: [...] }` de la ruta; si falta alguno, redirige a
    `/inicio` con aviso.
  - Si el perfil está inactivo, se cierra sesión y se muestra un mensaje.
- **Directiva `siPermiso`** para mostrar/ocultar elementos de la plantilla; en código, `@if
  (permisos.puede('x'))`.
- **Manejo de errores**: traducir los errores de Supabase Auth a mensajes en español (credenciales
  inválidas, usuario desactivado, demasiados intentos).

### Rutas

```
''                 → redirect 'inicio'
'login', 'recuperar-contrasena', 'nueva-contrasena'  [invitadoGuard*]  (features/auth)
''  (Shell)        [autenticadoGuard]
   'inicio'                                    (features/inicio)
   'usuarios'      [permisoGuard: usuarios.gestionar]  (features/usuarios)
'**'               → página no encontrada
```
*`nueva-contrasena` se abre desde el enlace del correo, que trae una sesión de recuperación; no
lleva `invitadoGuard`.

### Formularios

Login, recuperación y formulario de usuario con Signal Forms (`@angular/forms/signals`), con
validación por schema, mensajes accesibles (`aria-describedby`, foco al primer error) y botón
deshabilitado + indicador mientras se envía.

## 10. Lo que se deja al constructor

- Nombres exactos de archivos/símbolos dentro de la estructura propuesta.
- Detalle visual (con DaisyUI y los tokens del tema; ver §5).
- Si `siPermiso` es directiva estructural o de atributo.
- Estrategia exacta de tests, con mínimo: `PermisosService` (cálculo y recarga), guards,
  `AuthService` con cliente mockeado, y tests SQL (o scripts) de `tiene_permiso` y de las políticas
  RLS para cajero vs super admin.
- A futuro (no ahora): tabla de auditoría `auditoria_permisos` registrando quién cambió qué.

## 11. Contraseñas y correo (decidido por el usuario: invitación por correo)

- **Alta de cajeros:** el super administrador ingresa nombre, correo y rol; el cajero recibe una
  invitación por correo, abre el enlace y define su contraseña en `/nueva-contrasena`. Nadie más
  conoce nunca su contraseña.
- **Estado "invitación pendiente"** en la lista de usuarios (usuario de Auth sin
  `email_confirmed_at` / `last_sign_in_at`), con acción "reenviar invitación".
- **"Olvidé mi contraseña"** en el login: `resetPasswordForEmail` → enlace a `/nueva-contrasena`.
  La misma pantalla sirve para invitación y recuperación (detecta el evento `PASSWORD_RECOVERY` /
  la sesión del enlace). El mensaje tras solicitar recuperación es siempre neutro ("si el correo
  existe, recibirás un enlace") para no revelar qué correos están registrados.
- **Correo en desarrollo:** el stack local de Supabase captura los correos en su bandeja de pruebas
  (Mailpit/Inbucket); no se envía nada real.
- **Correo en producción:** hace falta configurar un **SMTP propio** en el proyecto hospedado (el
  correo incluido en Supabase está limitado a unos pocos envíos por hora). El proveedor (Resend,
  Brevo, SendGrid, Gmail SMTP de la OTB…) lo elige y configura el usuario; el README documenta los
  pasos. Plantillas de correo de invitación y recuperación traducidas al español.
- **URLs de redirección:** `Site URL` y `Redirect URLs` de Supabase Auth deben incluir
  `http://localhost:4200` y la URL de producción (aún no definida; se configura al desplegar).
- Requisitos de contraseña: mínimo 8 caracteres (configurado en Supabase Auth y validado en el
  formulario).
