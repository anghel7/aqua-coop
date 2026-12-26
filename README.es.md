# AquaCoop

[English](README.md) | **Español**

Sistema web para una cooperativa vecinal de agua potable (OTB). Hecho con Angular 22, Tailwind CSS, daisyUI y Supabase (Postgres, Auth y Edge Functions).

> La app todavía no está conectada a Supabase: la pantalla de login existe, pero iniciar sesión sigue en desarrollo. El backend que se describe aquí ya está listo.

Esta es la traducción de [README.md](README.md). Si no coinciden, vale la versión en inglés. Actualiza las dos en el mismo commit.

- [1. Instalación local](#1-instalación-local)
- [2. Pruebas](#2-pruebas)
- [3. Publicar en Supabase](#3-publicar-en-supabase)
- [4. Ajustes de Auth y correos](#4-ajustes-de-auth-y-correos)
- [5. Crear el super administrador](#5-crear-el-super-administrador)
- [6. Solución de problemas](#6-solución-de-problemas)

## 1. Instalación local

Necesitas [Node.js](https://nodejs.org/) (`^22.22.3`, `^24.15.0` o `>=26.0.0`) y [Docker Desktop](https://www.docker.com/products/docker-desktop/), que debe estar encendido. La CLI de Supabase y Deno se instalan con el proyecto.

```bash
npm install
npm run db:start
```

La primera vez se descargan varias imágenes de Docker y puede tardar. También se crean las tablas.

Crea el archivo `supabase/functions/.env.local`. Git lo ignora.

```bash
APP_URL=http://localhost:4200
```

[Crea el super administrador](#5-crear-el-super-administrador) en el Studio local. Después enciende la función que administra usuarios y la app, cada una en su propia terminal:

```bash
npx supabase functions serve admin-users --env-file supabase/functions/.env.local
```

```bash
npm start
```

| Dirección              | Qué es                                                 |
| ---------------------- | ------------------------------------------------------ |
| http://localhost:4200  | La app                                                 |
| http://127.0.0.1:54323 | Studio: tablas, usuarios y SQL                         |
| http://127.0.0.1:54324 | Bandeja local: todos los correos enviados en tu equipo |
| http://127.0.0.1:54321 | API de Supabase                                        |

Otros comandos útiles:

| Comando             | Qué hace                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `npm run db:reset`  | Vuelve a crear la base de datos local. **Borra todos los datos locales**, incluido el super administrador. |
| `npx supabase stop` | Apaga Supabase y conserva los datos.                                                                       |
| `npm run build`     | Compila la app en `dist/`.                                                                                 |

## 2. Pruebas

| Comando           | Qué prueba                                          | Necesita                 |
| ----------------- | --------------------------------------------------- | ------------------------ |
| `npm test`        | La app de Angular                                   | Nada más                 |
| `npm run fn:test` | Las reglas de la función `admin-users`              | Nada más                 |
| `npm run db:test` | Tablas, permisos y protecciones de la base de datos | Supabase local encendido |

`npm test` queda esperando cambios. Para ejecutarlo una sola vez, usa `npm test -- --watch=false`.

## 3. Publicar en Supabase

Crea un proyecto en [supabase.com](https://supabase.com/dashboard). Su referencia es el código que aparece en la dirección del panel: `supabase.com/dashboard/project/<project-ref>`.

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
npx supabase secrets set APP_URL=<production-url>
npx supabase functions deploy admin-users
```

`<production-url>` es la dirección pública de la app, por ejemplo `https://aquacoop.example.com`. Supabase le da sus claves a la función, así que no tienes que configurarlas.

No ejecutes `npx supabase config push`: `supabase/config.jsonc` tiene direcciones locales. Usa el panel, como explica la sección siguiente.

Comprueba que la función acepte peticiones solo desde tu app:

```bash
curl -i -X OPTIONS https://<project-ref>.supabase.co/functions/v1/admin-users
```

`access-control-allow-origin` debe mostrar tu dirección de producción. El Supabase local siempre muestra `*`, porque su puerta de entrada reemplaza el valor.

**Nunca pongas la clave secreta (`sb_secret_...`) en la app de Angular ni en Git.** Se salta todas las reglas de acceso.

## 4. Ajustes de Auth y correos

Configura esto en la sección **Authentication** del panel del proyecto:

| Ajuste                     | Valor                                 |
| -------------------------- | ------------------------------------- |
| Allow new users to sign up | Apagado: solo se entra por invitación |
| Site URL                   | `<production-url>`                    |
| Redirect URLs              | `<production-url>/new-password`       |
| Minimum password length    | `8`                                   |
| Email OTP expiration       | `86400` segundos (24 horas)           |

### Servicio de correo

Configura tu propio servicio SMTP antes de invitar a alguien. El que incluye Supabase envía 2 correos por hora, y solo a miembros de tu equipo de Supabase.

Escribe estos datos en los [ajustes de SMTP](https://supabase.com/dashboard/project/_/auth/smtp): servidor, puerto, usuario, contraseña, dirección y nombre del remitente. Los cuatro primeros te los da tu proveedor de correo.

### Plantillas de correo

Cópialas en [Email Templates](https://supabase.com/dashboard/project/_/auth/templates) después de configurar el SMTP. Sin él, los proyectos gratuitos creados desde el 3 de junio de 2026 no pueden cambiar las plantillas.

| Plantilla      | Asunto                                 | Contenido                            |
| -------------- | -------------------------------------- | ------------------------------------ |
| Invite user    | `Invitación a AquaCoop`                | `supabase/templates/invitation.html` |
| Reset password | `Restablece tu contraseña de AquaCoop` | `supabase/templates/recovery.html`   |

## 5. Crear el super administrador

Este rol es solo para el dueño del sistema. Se da con SQL y nunca desde la app. Los pasos son iguales en el Studio local y en el panel del proyecto:

1. Entra a **Authentication → Users → Add user → Create new user**. Escribe el correo y la contraseña, y deja activado **Auto Confirm User**.
2. Abre el **SQL Editor** y ejecuta esto con tu correo y tu nombre:

```sql
insert into public.profiles (id, full_name, role_id, password_set)
select u.id, 'Your Name', r.id, true
from auth.users u, public.roles r
where u.email = 'you@example.com' and r.code = 'super_admin';
```

Debe insertar una fila. Si no inserta ninguna, el correo no coincide con el del usuario que creaste.

## 6. Solución de problemas

**`npm run db:start` no logra conectarse a Docker.** Abre Docker Desktop y espera a que diga que está en marcha. Si sigue fallando, reinicia Docker Desktop.

**La función muestra `Missing environment variable APP_URL` en su registro.** En local, crea `supabase/functions/.env.local` (sección 1). En producción, ejecuta el comando `secrets set` (sección 3).

**`npm test` falla en Windows sin un motivo claro.** Revisa la letra de unidad de la terminal: las pruebas fallan desde `c:\` y pasan desde `C:\`. Ejecuta `cd C:\path\to\aqua-coop` y vuelve a intentarlo.

**Una invitación dice que el correo ya existe, pero la persona no aparece en la lista de usuarios.** Una invitación anterior quedó a medias y la persona abrió su enlace. En **Authentication → Users**, busca ese correo, comprueba que no tenga una fila en la tabla `profiles`, bórralo e invita otra vez a la persona.
