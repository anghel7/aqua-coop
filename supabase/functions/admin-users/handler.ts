// Rules of the admin-users Edge Function: who may do what, and what to answer.
// No Deno or Supabase imports here: index.ts provides the real dependencies, the tests provide fake ones.

export type StaffRoleCode = 'cashier' | 'meter_reader'; // super_admin is given only with SQL

export type AdminUsersRequest =
  | { action: 'invite'; email: string; fullName: string; roleCode: StaffRoleCode }
  | { action: UserAction; userId: string };

export type UserAction = 'resend_invitation' | 'deactivate' | 'reactivate' | 'send_password_reset';

export type ErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'invalid_data'
  | 'email_exists'
  | 'not_found'
  | 'last_super_admin'
  | 'own_account'
  | 'user_inactive'
  | 'internal_error';

export type AdminUsersResponse =
  { ok: true; userId?: string } | { ok: false; error: ErrorCode; message: string };

export interface Dependencies {
  /** The signed-in user behind the token, or null when the token is not valid. */
  getCaller(jwt: string): Promise<{ id: string; isSuperAdmin: boolean } | null>;
  /** Operations that need the secret key. */
  admin: {
    staffEmailExists(email: string): Promise<boolean>;
    invite(
      email: string,
      redirectTo: string,
    ): Promise<{ id: string } | { error: 'email_exists' | 'internal_error' }>;
    createProfile(
      id: string,
      fullName: string,
      roleCode: StaffRoleCode,
    ): Promise<'ok' | 'already_exists' | 'internal_error'>;
    getUser(id: string): Promise<{ email: string; active: boolean; passwordSet: boolean } | null>;
    setProfileActive(
      id: string,
      active: boolean,
    ): Promise<'ok' | 'last_super_admin' | 'internal_error'>;
    setBanned(id: string, banned: boolean): Promise<boolean>;
    sendRecovery(email: string, redirectTo: string): Promise<boolean>;
  };
  /** Public address of the Angular app. */
  appUrl: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const ERRORS: Record<ErrorCode, { status: number; message: string }> = {
  unauthenticated: { status: 401, message: 'Inicia sesión para continuar.' },
  forbidden: { status: 403, message: 'No tienes permiso para administrar usuarios.' },
  invalid_data: { status: 400, message: 'Los datos enviados no son válidos.' },
  email_exists: { status: 409, message: 'Ya existe un usuario con ese correo' },
  not_found: { status: 404, message: 'No se encontró el usuario.' },
  last_super_admin: {
    status: 409,
    message: 'No se puede desactivar al último super administrador.',
  },
  own_account: { status: 409, message: 'No puedes desactivar tu propia cuenta.' },
  user_inactive: { status: 409, message: 'El usuario está desactivado. Reactívalo primero.' },
  internal_error: { status: 500, message: 'Ocurrió un error. Inténtalo de nuevo.' },
};

const success: AdminUsersResponse = { ok: true };

function failure(error: ErrorCode, message = ERRORS[error].message): AdminUsersResponse {
  return { ok: false, error, message };
}

/** Answers one request. Every answer, errors included, carries the CORS headers. */
export async function handle(req: Request, deps: Dependencies): Promise<Response> {
  const cors = {
    'Access-Control-Allow-Origin': new URL(deps.appUrl).origin,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  let result: AdminUsersResponse;
  try {
    result = await processRequest(req, deps);
  } catch (error) {
    console.error('admin-users failed', error);
    result = failure('internal_error');
  }
  const status = result.ok ? 200 : ERRORS[result.error].status;
  return Response.json(result, { status, headers: cors });
}

/** Checks who is calling before reading what they ask for. */
async function processRequest(req: Request, deps: Dependencies): Promise<AdminUsersResponse> {
  const jwt = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const caller = jwt ? await deps.getCaller(jwt) : null;
  if (!caller) return failure('unauthenticated');
  if (!caller.isSuperAdmin) return failure('forbidden');

  const data = req.method === 'POST' ? parseRequest(await readJson(req)) : null;
  if (!data) return failure('invalid_data');

  const redirectTo = `${deps.appUrl.replace(/\/+$/, '')}/nueva-contrasena`;
  if (data.action === 'invite') return invite(data, deps.admin, redirectTo);
  if (data.action === 'deactivate' && data.userId === caller.id.toLowerCase()) {
    return failure('own_account');
  }
  return runUserAction(data.action, data.userId, deps.admin, redirectTo);
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** Returns the cleaned request, or null when something is missing or wrong. */
function parseRequest(body: unknown): AdminUsersRequest | null {
  if (typeof body !== 'object' || body === null) return null;
  const { action, email, fullName, roleCode, userId } = body as Record<string, unknown>;

  switch (action) {
    case 'invite': {
      if (typeof email !== 'string' || typeof fullName !== 'string') return null;
      if (roleCode !== 'cashier' && roleCode !== 'meter_reader') return null;
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = fullName.trim();
      if (!EMAIL_PATTERN.test(cleanEmail) || !cleanName) return null;
      return { action, email: cleanEmail, fullName: cleanName, roleCode };
    }
    case 'resend_invitation':
    case 'deactivate':
    case 'reactivate':
    case 'send_password_reset': {
      if (typeof userId !== 'string') return null;
      const id = userId.toLowerCase();
      return UUID_PATTERN.test(id) ? { action, userId: id } : null;
    }
    default:
      return null;
  }
}

async function invite(
  data: Extract<AdminUsersRequest, { action: 'invite' }>,
  admin: Dependencies['admin'],
  redirectTo: string,
): Promise<AdminUsersResponse> {
  // Supabase does not fail when inviting a pending email again: it returns the same user.
  if (await admin.staffEmailExists(data.email)) return failure('email_exists');

  const invited = await admin.invite(data.email, redirectTo);
  if ('error' in invited) return failure(invited.error);

  const created = await admin.createProfile(invited.id, data.fullName, data.roleCode);
  if (created === 'already_exists') return failure('email_exists');
  if (created === 'internal_error') {
    // Nothing is deleted: without a profile the account has no access, and inviting again completes it.
    return failure('internal_error', 'No se pudo completar la invitación. Inténtalo de nuevo.');
  }
  return { ok: true, userId: invited.id };
}

async function runUserAction(
  action: UserAction,
  userId: string,
  admin: Dependencies['admin'],
  redirectTo: string,
): Promise<AdminUsersResponse> {
  const user = await admin.getUser(userId);
  if (!user) return failure('not_found');

  switch (action) {
    case 'deactivate': {
      // The profile goes first because it cuts the access to the data at once.
      const updated = await admin.setProfileActive(userId, false);
      if (updated !== 'ok') return failure(updated);
      return (await admin.setBanned(userId, true)) ? success : failure('internal_error');
    }
    case 'reactivate': {
      if (!(await admin.setBanned(userId, false))) return failure('internal_error');
      const updated = await admin.setProfileActive(userId, true);
      return updated === 'ok' ? success : failure(updated);
    }
    case 'resend_invitation': {
      if (!user.active) return failure('user_inactive');
      if (user.passwordSet) {
        return failure('invalid_data', 'El usuario ya creó su contraseña.');
      }
      const invited = await admin.invite(user.email, redirectTo);
      if (!('error' in invited)) return success;
      if (invited.error !== 'email_exists') return failure(invited.error);
      // The link was opened but no password was created: Supabase only allows a recovery link now.
      return sendRecovery(user.email, admin, redirectTo);
    }
    case 'send_password_reset':
      if (!user.active) return failure('user_inactive');
      return sendRecovery(user.email, admin, redirectTo);
  }
}

async function sendRecovery(
  email: string,
  admin: Dependencies['admin'],
  redirectTo: string,
): Promise<AdminUsersResponse> {
  return (await admin.sendRecovery(email, redirectTo)) ? success : failure('internal_error');
}
