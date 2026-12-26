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
- Tres roles iniciales:
  - **Super administrador**: puede hacer todo. Es solo quien creó el sistema; crea los perfiles del
    personal de la OTB, que usa los otros dos roles.
  - **Administrador (Cajero)**: permisos limitados; principalmente llena formularios.
  - **Lector de medidores**: sin permisos hasta que exista el módulo de lecturas; por ahora solo ve
    el inicio.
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
- Pantalla "Mi cuenta" para cambiar la contraseña desde adentro; por ahora se usa "¿Olvidaste tu
  contraseña?".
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
- **Idioma:** archivos, código, base de datos y commits en inglés; en español solo lo que ve el usuario
  (textos, mensajes, correos y direcciones como `/inicio`).
- **Entorno Supabase:** existe un proyecto hospedado en blanco (del usuario). Docker 27 está
  instalado en la máquina de desarrollo. **Decisión (del diseñador):** desarrollo local con Supabase
  CLI (como `devDependency`) + Docker: migraciones y pruebas SQL (pgTAP) contra la base local
  con `supabase db reset`; luego `supabase link` + `supabase db push` y `supabase functions deploy`
  al proyecto hospedado. `environment.development.ts` apunta al stack local y `environment.ts` al
  hospedado.

## 6. Enfoques considerados

| Enfoque | Descripción | Ventaja | Desventaja |
|---|---|---|---|
| **A. Permisos en tablas, verificación por consulta** (elegido) | Tablas de roles/permisos/ajustes; función SQL `has_permission()` usada por RLS; Angular carga la lista de permisos efectivos | Revocación inmediata; una sola fuente de verdad | Una búsqueda extra por consulta protegida (despreciable a escala OTB) |
| B. Permisos en el JWT (Custom Access Token Hook) | Mismas tablas, permisos copiados al token al iniciar sesión | Verificación sin consultas | Revocación demora hasta que se renueva el token (~1 h) |
| C. Roles fijos con permisos en código | Sin tablas de permisos | Lo más simple | No permite ajustes por usuario: descartado |

**Elegido: A**, porque la revocación debe ser inmediata en un sistema que maneja dinero. B puede
sumarse encima en el futuro si el rendimiento lo exigiera.

## 7. Modelo de datos (Supabase / Postgres)

Esquema `public`, migraciones versionadas con Supabase CLI en `supabase/migrations/`. Los roles y
permisos iniciales van en la migración, porque `supabase db push` no aplica `seed.sql` por defecto.

```
roles
  id            smallint PK
  code          text UNIQUE   -- 'super_admin', 'cashier', 'meter_reader'
  name          text          -- 'Super administrador', 'Administrador (Cajero)', 'Lector de medidores'

permissions
  id            smallint PK
  code          text UNIQUE   -- formato 'module.action', p. ej. 'users.manage'
  description   text          -- en español, visible en la UI
  module        text          -- para agrupar en la UI
  module_label  text          -- en español, visible en la UI
  assignable    boolean NOT NULL DEFAULT true  -- false = no se puede ajustar por usuario

role_permissions               -- permisos por defecto de cada rol
  role_id       FK roles
  permission_id FK permissions
  PK (role_id, permission_id)

profiles                       -- 1:1 con auth.users
  id            uuid PK FK auth.users ON DELETE CASCADE
  full_name     text NOT NULL CHECK (btrim(full_name) <> '')
  role_id       FK roles NOT NULL
  active        boolean NOT NULL DEFAULT true
  password_set  boolean NOT NULL DEFAULT false  -- true cuando la persona creó su contraseña
  created_at    timestamptz DEFAULT now()
  updated_at    timestamptz

user_permissions               -- ajustes por usuario
  user_id       FK profiles ON DELETE CASCADE
  permission_id FK permissions
  type          text CHECK (type IN ('grant','revoke'))
  PK (user_id, permission_id)  -- un permiso no puede estar concedido y revocado a la vez
```

### Reglas de cálculo

Permisos efectivos de un usuario =
`(permisos de su rol ∪ concedidos) − revocados`, y **vacío si `active = false`**.

El **super administrador** es un caso especial: `has_permission()` devuelve `true` para cualquier
permiso si el usuario es `super_admin` activo. No se le aplican ajustes (la UI no los ofrece y un
trigger lo impide).

### Funciones SQL (`SECURITY DEFINER`, `search_path` fijado, solo para autenticados salvo indicación)

- `has_permission(p_code text) returns boolean` — para `auth.uid()`. Usada en políticas RLS.
- `is_super_admin() returns boolean`.
- `my_permissions() returns text[]` — permisos efectivos que carga Angular (para super admin, todos
  los códigos existentes).
- `list_users()` — usuarios con correo y estado de invitación; solo super administrador.
- `mark_password_set()` — registra que el propio usuario creó su contraseña.
- `staff_email_exists(p_email text)` — si ya hay una cuenta con perfil para ese correo; solo para la Edge Function.

### Políticas RLS

- RLS activado en **todas** las tablas, con `grant` explícitos; `anon` no tiene acceso.
- `roles`, `permissions`, `role_permissions`: lectura para autenticados; se cambian solo por migración.
- `profiles`: cada usuario lee el suyo; el super administrador lee todos y edita nombre y rol. `active`
  y `password_set` no se pueden escribir desde el cliente.
- `user_permissions`: lectura del propio usuario; escritura solo del super administrador.
- Tablas de negocio futuras: cada política usa `has_permission('module.action')`.

Una edición o borrado que RLS no permite **no da error: afecta 0 filas**. El cliente debe comprobarlo.

### Protecciones

- Trigger que impide desactivar o cambiar el rol del **último super administrador activo**.
- Nadie puede cambiar su propio rol ni estado; la Edge Function aplica la misma regla.
- El rol de super administrador no se puede dar desde la aplicación ni desde la Edge Function.
- Los usuarios no se borran; se desactivan (preserva el historial de quién registró qué cobro).

### Catálogo inicial de permisos

- `users.manage` — crear/editar usuarios, roles y ajustes de permisos.

**Decisión (del diseñador):** la gestión de usuarios es **exclusiva del super administrador y no
delegable** (`assignable = false`). Las políticas RLS de `profiles` y `user_permissions` y la Edge
Function verifican `is_super_admin()`, no el permiso. Así se evita toda escalada de privilegios.

Cada módulo de negocio futuro agrega sus permisos por migración (p. ej. `payments.create`,
`readings.create`) y los asigna a `cashier` o `meter_reader` en `role_permissions`.

## 8. Operaciones privilegiadas: Edge Functions

Crear usuarios en Supabase Auth requiere la clave secreta, que nunca va al frontend. La Edge Function
`admin-users` (Deno, en `supabase/functions/`) ofrece estas acciones:

- **`invite`**: `auth.admin.inviteUserByEmail(email, { redirectTo: <app>/nueva-contrasena })` + fila en
  `profiles` con nombre y rol. Antes comprueba que el correo no tenga cuenta, porque Supabase no da error al
  invitar a alguien pendiente. Si falla el perfil no se borra nada: se repite la invitación.
- **`resend_invitation`**: para quien aún no creó su contraseña. Si ya abrió la invitación, Supabase no
  permite reinvitarlo y se le envía un enlace de recuperación, que lleva a la misma pantalla.
- **`deactivate` / `reactivate`**: cambia `active` y además banea/desbanea al usuario en Auth. Al desactivar,
  primero el perfil; al reactivar, primero el desbaneo. Si falla a la mitad, se puede repetir.
- **`send_password_reset`**: el super administrador envía el correo de recuperación a un usuario.

No se envían correos a usuarios desactivados. La función usa las claves nuevas de Supabase (publishable y
secret), porque `anon` y `service_role` se retiran a principios de 2027.

Cada invocación valida el JWT del llamador y verifica que sea super administrador antes de usar el
cliente con la clave secreta.

**Decisión (del diseñador):** **cambiar el correo de inicio de sesión queda fuera** de esta etapa; si
hace falta, se desactiva la cuenta y se crea otra.

Editar nombre, rol y ajustes de permisos **no** necesita Edge Function: usa el cliente normal y lo
protege RLS.

### Super administrador

**Decisión (del usuario):** por ahora la OTB depende de él para invitar, desactivar y ajustar permisos.

Se crea a mano: usuario en el panel de Supabase + `insert` en `profiles` con rol `super_admin`,
documentado en el README como paso de instalación.

## 9. Arquitectura Angular

### Estructura de carpetas

```
src/
  environments/                    # supabaseUrl, supabasePublishableKey (públicas), appUrl
  app/
    core/
      supabase/supabase.client.ts  # InjectionToken<SupabaseClient> + provider
      auth/
        auth.service.ts            # sesión y perfil (signals), ingreso, salida, contraseñas
        permissions.service.ts     # permisos efectivos (signal), has()
        auth.guards.ts             # authReadyGuard, authenticatedGuard, guestGuard, permissionGuard
        idle.service.ts            # cierre por inactividad
        auth-errors.ts             # errores traducidos al español
        auth.models.ts             # UserProfile, RoleCode, PermissionCode
      layout/                      # shell.ts, nav-menu/, account-menu/
    shared/
      directives/has-permission.directive.ts   # *hasPermission="'users.manage'"
      components/                  # notifications/, confirm-dialog/, page-header/,
                                   # user-avatar/, theme-picker/
    features/
      home/                        # portada pública
      auth/                        # login/, password-recovery/, new-password/
      dashboard/                   # panel interno (placeholder)
      settings/                    # enlaces de configuración
      users/                       # user-list/, user-form/, user-permissions/
      not-found/
supabase/
  migrations/  tests/  templates/  functions/admin-users/
```

### Piezas principales

- **Cliente Supabase**: `createClient()` una sola vez, expuesto por `InjectionToken`. La sesión se
  conserva hasta cerrarla o hasta que venza por inactividad; por eso el login no ofrece "Recordarme".
- **Inactividad**: `IdleService` cierra la sesión tras 30 minutos sin uso, con un aviso 2 minutos antes.
  La actividad se comparte entre pestañas.
- **Arranque**: la sesión se carga sin bloquear la app, para que la portada abra aunque falle la red.
  Los guards esperan a que termine, con un máximo de 5 segundos, de modo que recargar una ruta interna no redirige mal.
- **`AuthService`**: signals `session`, `profile`, `authenticated`. No consulta Supabase dentro del
  callback de `onAuthStateChange`, porque puede bloquear la sesión.
- **`PermissionsService`**: recarga al iniciar sesión, al renovarse el token y al volver a la pestaña.
  Una falla de red conserva los permisos cargados; la base de datos siempre rechaza lo no permitido.
- **Guards** (funcionales, `canActivate`; un `canMatch` en el Shell mandaría al login las direcciones
  inexistentes):
  - `authenticatedGuard` → sin sesión, va a `/login` guardando la dirección de retorno; sin contraseña
    creada, va a `/nueva-contrasena`.
  - `guestGuard` → con sesión, va a `/inicio`.
  - `permissionGuard` → si falta un permiso de `data.permissions`, va a `/inicio` con un aviso.
- **Salida**: al terminar la sesión por cualquier motivo, el Shell navega a `/login`.

### Layout interno

Según los mockups del cliente: barra con la marca y un círculo de iniciales que abre la cuenta (nombre,
rol, tema y salida); menú con dos grupos, trabajo diario y configuración, fijo en escritorio y
desplegable en celular. "Usuarios" son las cuentas del personal, va dentro de "Ajustes" y es distinto de
"Miembros", que son los socios y tendrá su propio módulo.

### Rutas

```
''                                              (features/home, pública)
'login', 'recuperar-contrasena'  [guestGuard]   (features/auth)
'nueva-contrasena'               [authReadyGuard]
''  (Shell)                      [authenticatedGuard]
   'inicio'                                     (features/dashboard)
   'ajustes'           [permissionGuard: users.manage]  (features/settings)
   'ajustes/usuarios'  [permissionGuard: users.manage]  (features/users)
'**'                                            (features/not-found)
```

### Formularios

Login, recuperación y formulario de usuario con Signal Forms (`@angular/forms/signals`), con
validación por schema, mensajes accesibles (`aria-describedby`, foco al primer error) y botón
deshabilitado + indicador mientras se envía.

## 10. Lo que se deja al constructor

- Nombres exactos de archivos/símbolos dentro de la estructura propuesta.
- Detalle visual (con DaisyUI y los tokens del tema; ver §5).
- Estrategia exacta de tests, con mínimo: `PermissionsService` (cálculo y recarga), guards,
  `AuthService` con cliente mockeado, y tests SQL (o scripts) de `has_permission` y de las políticas
  RLS para cajero vs super admin.
- A futuro (no ahora): tabla de auditoría `permission_audit` registrando quién cambió qué.

## 11. Contraseñas y correo (decidido por el usuario: invitación por correo)

- **Alta de personal:** el super administrador ingresa nombre, correo y rol; la persona recibe una
  invitación por correo, abre el enlace y define su contraseña en `/nueva-contrasena`. Nadie más
  conoce nunca su contraseña.
- **Vencimiento:** los enlaces de invitación y de recuperación duran 24 horas.
- **Estado "invitación pendiente"** en la lista de usuarios (`profiles.password_set = false`,
  aunque ya haya abierto el enlace), con acción "reenviar invitación".
- **"Olvidé mi contraseña"** en el login: `resetPasswordForEmail` → enlace a `/nueva-contrasena`.
  La misma pantalla sirve para invitación y recuperación (ambos enlaces abren
  una sesión). El mensaje tras solicitar recuperación es siempre neutro ("si el correo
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
