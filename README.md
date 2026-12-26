# AquaCoop

**English** | [Español](README.es.md)

Web system for a neighborhood drinking-water cooperative (OTB). Built with Angular 22, Tailwind CSS, daisyUI and Supabase (Postgres, Auth and Edge Functions).

> The app is not connected to Supabase yet: the login screen exists, but signing in is still in development. The backend described here is ready.

- [1. Local setup](#1-local-setup)
- [2. Tests](#2-tests)
- [3. Deploy to Supabase](#3-deploy-to-supabase)
- [4. Auth and email settings](#4-auth-and-email-settings)
- [5. Create the super admin](#5-create-the-super-admin)
- [6. Troubleshooting](#6-troubleshooting)

## 1. Local setup

You need [Node.js](https://nodejs.org/) (`^22.22.3`, `^24.15.0` or `>=26.0.0`) and [Docker Desktop](https://www.docker.com/products/docker-desktop/), which must be running. The Supabase CLI and Deno are installed with the project.

```bash
npm install
npm run db:start
```

The first start downloads several Docker images and can take a while. It also creates the tables.

Create the file `supabase/functions/.env.local`. Git ignores it.

```bash
APP_URL=http://localhost:4200
```

[Create the super admin](#5-create-the-super-admin) in the local Studio. Then start the function that manages users and the app, each in its own terminal:

```bash
npx supabase functions serve admin-users --env-file supabase/functions/.env.local
```

```bash
npm start
```

| Address                | What it is                                     |
| ---------------------- | ---------------------------------------------- |
| http://localhost:4200  | The app                                        |
| http://127.0.0.1:54323 | Studio: tables, users and SQL                  |
| http://127.0.0.1:54324 | Local inbox: every email sent on your computer |
| http://127.0.0.1:54321 | Supabase API                                   |

Other useful commands:

| Command             | What it does                                                                          |
| ------------------- | ------------------------------------------------------------------------------------- |
| `npm run db:reset`  | Rebuilds the local database. **It deletes all local data**, the super admin included. |
| `npx supabase stop` | Stops Supabase and keeps the data.                                                    |
| `npm run build`     | Builds the app into `dist/`.                                                          |

## 2. Tests

| Command           | What it tests                                      | Needs                  |
| ----------------- | -------------------------------------------------- | ---------------------- |
| `npm test`        | The Angular app                                    | Nothing else           |
| `npm run fn:test` | The rules of the `admin-users` function            | Nothing else           |
| `npm run db:test` | Tables, permissions and safeguards of the database | Local Supabase running |

`npm test` keeps watching for changes. To run it once, use `npm test -- --watch=false`.

## 3. Deploy to Supabase

Create a project at [supabase.com](https://supabase.com/dashboard). Its reference is the code in the dashboard address: `supabase.com/dashboard/project/<project-ref>`.

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
npx supabase secrets set APP_URL=<production-url>
npx supabase functions deploy admin-users
```

`<production-url>` is the public address of the app, such as `https://aquacoop.example.com`. Supabase gives the function its keys, so you do not need to set them.

Do not run `npx supabase config push`: `supabase/config.jsonc` has local addresses. Use the dashboard, as described in the next section.

Check that the function accepts requests only from your app:

```bash
curl -i -X OPTIONS https://<project-ref>.supabase.co/functions/v1/admin-users
```

`access-control-allow-origin` must show your production address. The local Supabase always shows `*`, because its gateway replaces the value.

**Never put the secret key (`sb_secret_...`) in the Angular app or in Git.** It skips every access rule.

## 4. Auth and email settings

Set these in the **Authentication** section of the project dashboard:

| Setting                    | Value                               |
| -------------------------- | ----------------------------------- |
| Allow new users to sign up | Off: people join only by invitation |
| Site URL                   | `<production-url>`                  |
| Redirect URLs              | `<production-url>/new-password`     |
| Minimum password length    | `8`                                 |
| Email OTP expiration       | `86400` seconds (24 hours)          |

### Email service

Set up your own SMTP service before inviting anyone. The one included in Supabase sends 2 emails per hour, and only to members of your Supabase team.

Enter these in the [SMTP settings](https://supabase.com/dashboard/project/_/auth/smtp): host, port, user, password, sender address and sender name. Your email provider gives you the first four.

### Email templates

Copy them into [Email Templates](https://supabase.com/dashboard/project/_/auth/templates) after setting up SMTP. Free projects created since June 3, 2026 cannot change the templates without it.

| Template       | Subject                                | Content                              |
| -------------- | -------------------------------------- | ------------------------------------ |
| Invite user    | `Invitación a AquaCoop`                | `supabase/templates/invitation.html` |
| Reset password | `Restablece tu contraseña de AquaCoop` | `supabase/templates/recovery.html`   |

## 5. Create the super admin

This role is only for the owner of the system. It is given with SQL and never from the app. The steps are the same in the local Studio and in the project dashboard:

1. Go to **Authentication → Users → Add user → Create new user**. Enter the email and password, and keep **Auto Confirm User** on.
2. Open the **SQL Editor** and run this with your email and name:

```sql
insert into public.profiles (id, full_name, role_id, password_set)
select u.id, 'Your Name', r.id, true
from auth.users u, public.roles r
where u.email = 'you@example.com' and r.code = 'super_admin';
```

It must insert one row. If it inserts none, the email does not match the user you created.

## 6. Troubleshooting

**`npm run db:start` cannot connect to Docker.** Open Docker Desktop and wait until it says it is running. If it still fails, restart Docker Desktop.

**The function answers `Missing environment variable APP_URL` in its log.** Locally, create `supabase/functions/.env.local` (section 1). In production, run the `secrets set` command (section 3).

**`npm test` fails on Windows without a clear reason.** Check the drive letter of the terminal: the tests fail from `c:\` and pass from `C:\`. Run `cd C:\path\to\aqua-coop` and try again.

**An invitation says the email already exists, but the person is not in the list of users.** An earlier invitation stopped halfway and the person opened its link. In **Authentication → Users**, find that email, check that it has no row in the `profiles` table, delete it and invite the person again.
