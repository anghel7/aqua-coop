import { deepStrictEqual as equal } from 'node:assert/strict';
import { type Dependencies, handle } from './handler.ts';

const CALLER_ID = '00000000-0000-4000-8000-000000000001';
const USER_ID = '00000000-0000-4000-8000-000000000002';
const REDIRECT = 'https://app.test/nueva-contrasena';
const INVITE = {
  action: 'invite',
  email: 'ana@test.com',
  fullName: 'Ana Pérez',
  roleCode: 'cashier',
};

type Admin = Dependencies['admin'];

/** Fake Supabase: every operation succeeds unless overridden, and each call is recorded in order. */
function setup(admin: Partial<Admin> = {}, caller: Partial<Pick<Dependencies, 'getCaller'>> = {}) {
  const calls: unknown[][] = [];
  const defaults: Admin = {
    staffEmailExists: () => Promise.resolve(false),
    invite: () => Promise.resolve({ id: USER_ID }),
    createProfile: () => Promise.resolve('ok'),
    getUser: () => Promise.resolve({ email: 'ana@test.com', active: true, passwordSet: true }),
    setProfileActive: () => Promise.resolve('ok'),
    setBanned: () => Promise.resolve(true),
    sendRecovery: () => Promise.resolve(true),
  };
  const recorded = Object.fromEntries(
    Object.entries({ ...defaults, ...admin }).map(([name, run]) => [
      name,
      (...args: unknown[]) => {
        calls.push([name, ...args]);
        return (run as (...args: unknown[]) => unknown)(...args);
      },
    ]),
  ) as unknown as Admin;
  const deps: Dependencies = {
    getCaller: () => Promise.resolve({ id: CALLER_ID, isSuperAdmin: true }),
    ...caller,
    admin: recorded,
    appUrl: 'https://app.test',
  };
  return { deps, calls, names: () => calls.map(([name]) => name) };
}

function request(
  body: unknown,
  headers: Record<string, string> = { Authorization: 'Bearer token' },
) {
  return new Request('https://fn.test/admin-users', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** Sends the request and returns the status with the parsed answer. */
async function send(deps: Dependencies, body: unknown, headers?: Record<string, string>) {
  const response = await handle(request(body, headers), deps);
  return { status: response.status, headers: response.headers, ...(await response.json()) };
}

const pendingUser = () =>
  Promise.resolve({ email: 'ana@test.com', active: true, passwordSet: false });
const inactiveUser = () =>
  Promise.resolve({ email: 'ana@test.com', active: false, passwordSet: false });

// Access

Deno.test('without a session it answers 401', async () => {
  const { deps, calls } = setup();
  const answer = await send(deps, INVITE, {});
  equal([answer.status, answer.error], [401, 'unauthenticated']);
  equal(calls, []);
});

Deno.test('an invalid token answers 401', async () => {
  const { deps, calls } = setup({}, { getCaller: () => Promise.resolve(null) });
  const answer = await send(deps, INVITE);
  equal([answer.status, answer.error], [401, 'unauthenticated']);
  equal(calls, []);
});

Deno.test('someone who is not a super admin gets 403 and nothing runs', async () => {
  const { deps, calls } = setup(
    {},
    {
      getCaller: () => Promise.resolve({ id: CALLER_ID, isSuperAdmin: false }),
    },
  );
  for (const body of [INVITE, { action: 'deactivate', userId: USER_ID }]) {
    const answer = await send(deps, body);
    equal([answer.status, answer.error], [403, 'forbidden']);
  }
  equal(calls, []);
});

Deno.test('the token reaches getCaller without the Bearer prefix', async () => {
  let received = '';
  const { deps } = setup(
    {},
    {
      getCaller: (jwt) => {
        received = jwt;
        return Promise.resolve(null);
      },
    },
  );
  await send(deps, INVITE, { Authorization: 'Bearer abc.def' });
  equal(received, 'abc.def');
});

// Data

Deno.test('invalid data answers 400 and nothing runs', async () => {
  const { deps, calls } = setup();
  const invalid: unknown[] = [
    'not json',
    null,
    [],
    {},
    { action: 'other', userId: USER_ID },
    { ...INVITE, email: 'not-an-email' },
    { ...INVITE, email: 5 },
    { ...INVITE, fullName: '   ' },
    { ...INVITE, roleCode: 'other' },
    { ...INVITE, roleCode: 'super_admin' },
    { action: 'deactivate' },
    { action: 'deactivate', userId: 'not-an-id' },
  ];
  for (const body of invalid) {
    const answer = await send(deps, body);
    equal([answer.status, answer.error], [400, 'invalid_data'], JSON.stringify(body));
  }
  equal(calls, []);
});

// Invite

Deno.test('invite sends the email and creates the profile, for both staff roles', async () => {
  for (const roleCode of ['cashier', 'meter_reader']) {
    const { deps, calls } = setup();
    const answer = await send(deps, { ...INVITE, roleCode });
    equal([answer.status, answer.ok, answer.userId], [200, true, USER_ID]);
    equal(calls, [
      ['staffEmailExists', 'ana@test.com'],
      ['invite', 'ana@test.com', REDIRECT],
      ['createProfile', USER_ID, 'Ana Pérez', roleCode],
    ]);
  }
});

Deno.test('invite cleans the email and the name', async () => {
  const { deps, calls } = setup();
  await send(deps, { ...INVITE, email: '  Ana@Test.COM ', fullName: '  Ana Pérez ' });
  equal(calls, [
    ['staffEmailExists', 'ana@test.com'],
    ['invite', 'ana@test.com', REDIRECT],
    ['createProfile', USER_ID, 'Ana Pérez', 'cashier'],
  ]);
});

Deno.test(
  'inviting an email that already has an account answers 409 and touches nobody',
  async () => {
    const { deps, names } = setup({ staffEmailExists: () => Promise.resolve(true) });
    const answer = await send(deps, INVITE);
    equal(
      [answer.status, answer.error, answer.message],
      [409, 'email_exists', 'Ya existe un usuario con ese correo'],
    );
    equal(names(), ['staffEmailExists']);
  },
);

Deno.test('email_exists from Supabase answers 409', async () => {
  const { deps, names } = setup({ invite: () => Promise.resolve({ error: 'email_exists' }) });
  const answer = await send(deps, INVITE);
  equal([answer.status, answer.message], [409, 'Ya existe un usuario con ese correo']);
  equal(names(), ['staffEmailExists', 'invite']);
});

Deno.test('a failed email answers 500 and creates no profile', async () => {
  const { deps, names } = setup({ invite: () => Promise.resolve({ error: 'internal_error' }) });
  const answer = await send(deps, INVITE);
  equal([answer.status, answer.error], [500, 'internal_error']);
  equal(names(), ['staffEmailExists', 'invite']);
});

Deno.test('two invitations at the same time: the second answers 409', async () => {
  const { deps } = setup({ createProfile: () => Promise.resolve('already_exists') });
  const answer = await send(deps, INVITE);
  equal([answer.status, answer.error], [409, 'email_exists']);
});

Deno.test('if the profile fails it answers 500, and inviting again works', async () => {
  let attempts = 0;
  const { deps } = setup({
    createProfile: () => Promise.resolve(++attempts === 1 ? 'internal_error' : 'ok'),
  });
  const first = await send(deps, INVITE);
  equal(
    [first.status, first.message],
    [500, 'No se pudo completar la invitación. Inténtalo de nuevo.'],
  );
  equal((await send(deps, INVITE)).status, 200);
});

// Actions on an existing user

Deno.test('an unknown user answers 404 for every action', async () => {
  for (const action of ['resend_invitation', 'deactivate', 'reactivate', 'send_password_reset']) {
    const { deps, names } = setup({ getUser: () => Promise.resolve(null) });
    const answer = await send(deps, { action, userId: USER_ID });
    equal([answer.status, answer.error], [404, 'not_found'], action);
    equal(names(), ['getUser']);
  }
});

Deno.test('deactivate cuts the data access first and then blocks the account', async () => {
  const { deps, calls } = setup();
  const answer = await send(deps, { action: 'deactivate', userId: USER_ID });
  equal([answer.status, answer.ok], [200, true]);
  equal(calls.slice(1), [
    ['setProfileActive', USER_ID, false],
    ['setBanned', USER_ID, true],
  ]);
});

Deno.test('nobody deactivates their own account, however the id is written', async () => {
  const caller = 'abcdef00-0000-4000-8000-000000000001';
  const { deps, calls } = setup(
    {},
    {
      getCaller: () => Promise.resolve({ id: caller, isSuperAdmin: true }),
    },
  );
  for (const userId of [caller, caller.toUpperCase()]) {
    const answer = await send(deps, { action: 'deactivate', userId });
    equal([answer.status, answer.error], [409, 'own_account']);
  }
  equal(calls, []);
});

Deno.test('the last super admin is not deactivated nor blocked', async () => {
  const { deps, names } = setup({ setProfileActive: () => Promise.resolve('last_super_admin') });
  const answer = await send(deps, { action: 'deactivate', userId: USER_ID });
  equal([answer.status, answer.error], [409, 'last_super_admin']);
  equal(names(), ['getUser', 'setProfileActive']);
});

Deno.test('a half-finished deactivation answers 500 and can be repeated', async () => {
  let active = true;
  let attempts = 0;
  const { deps } = setup({
    getUser: () => Promise.resolve({ email: 'ana@test.com', active, passwordSet: true }),
    setProfileActive: (_id, value) => {
      active = value;
      return Promise.resolve('ok');
    },
    setBanned: () => Promise.resolve(++attempts > 1),
  });
  equal((await send(deps, { action: 'deactivate', userId: USER_ID })).status, 500);
  equal(active, false);
  equal((await send(deps, { action: 'deactivate', userId: USER_ID })).status, 200);
});

Deno.test('reactivate unblocks the account first and then restores the access', async () => {
  const { deps, calls } = setup({ getUser: inactiveUser });
  const answer = await send(deps, { action: 'reactivate', userId: USER_ID });
  equal(answer.status, 200);
  equal(calls.slice(1), [
    ['setBanned', USER_ID, false],
    ['setProfileActive', USER_ID, true],
  ]);
});

Deno.test('if unblocking fails the access is not restored', async () => {
  const { deps, names } = setup({ getUser: inactiveUser, setBanned: () => Promise.resolve(false) });
  equal((await send(deps, { action: 'reactivate', userId: USER_ID })).status, 500);
  equal(names(), ['getUser', 'setBanned']);
});

Deno.test('resend_invitation invites a pending user again', async () => {
  const { deps, calls } = setup({ getUser: pendingUser });
  equal((await send(deps, { action: 'resend_invitation', userId: USER_ID })).status, 200);
  equal(calls.slice(1), [['invite', 'ana@test.com', REDIRECT]]);
});

Deno.test(
  'resend_invitation sends a recovery link if the invitation was already opened',
  async () => {
    const { deps, calls } = setup({
      getUser: pendingUser,
      invite: () => Promise.resolve({ error: 'email_exists' }),
    });
    equal((await send(deps, { action: 'resend_invitation', userId: USER_ID })).status, 200);
    equal(calls.slice(2), [['sendRecovery', 'ana@test.com', REDIRECT]]);
  },
);

Deno.test('resend_invitation is rejected once the password exists', async () => {
  const { deps, names } = setup();
  const answer = await send(deps, { action: 'resend_invitation', userId: USER_ID });
  equal([answer.status, answer.error], [400, 'invalid_data']);
  equal(names(), ['getUser']);
});

Deno.test('send_password_reset sends the recovery link', async () => {
  const { deps, calls } = setup();
  equal((await send(deps, { action: 'send_password_reset', userId: USER_ID })).status, 200);
  equal(calls.slice(1), [['sendRecovery', 'ana@test.com', REDIRECT]]);
});

Deno.test('a failed recovery email answers 500', async () => {
  const { deps } = setup({ sendRecovery: () => Promise.resolve(false) });
  equal((await send(deps, { action: 'send_password_reset', userId: USER_ID })).status, 500);
});

Deno.test('no email is sent to an inactive user', async () => {
  for (const action of ['resend_invitation', 'send_password_reset']) {
    const { deps, names } = setup({ getUser: inactiveUser });
    const answer = await send(deps, { action, userId: USER_ID });
    equal([answer.status, answer.error], [409, 'user_inactive'], action);
    equal(names(), ['getUser']);
  }
});

// Answers

Deno.test('an unexpected failure answers 500 without details and keeps CORS', async () => {
  const original = console.error;
  console.error = () => {};
  try {
    const { deps } = setup({ staffEmailExists: () => Promise.reject(new Error('secret detail')) });
    const answer = await send(deps, INVITE);
    equal([answer.status, answer.error], [500, 'internal_error']);
    equal(answer.message.includes('secret detail'), false);
    equal(answer.headers.get('Access-Control-Allow-Origin'), 'https://app.test');
  } finally {
    console.error = original;
  }
});

Deno.test('OPTIONS answers the CORS check without a session', async () => {
  const { deps, calls } = setup();
  const response = await handle(new Request('https://fn.test/', { method: 'OPTIONS' }), deps);
  equal(response.status, 204);
  equal(response.headers.get('Access-Control-Allow-Origin'), 'https://app.test');
  equal(
    response.headers.get('Access-Control-Allow-Headers'),
    'authorization, content-type, apikey, x-client-info',
  );
  equal(calls, []);
});

Deno.test('a final slash in appUrl does not break the origin or the link', async () => {
  const { deps, calls } = setup();
  const answer = await send({ ...deps, appUrl: 'https://app.test/' }, INVITE);
  equal(answer.headers.get('Access-Control-Allow-Origin'), 'https://app.test');
  equal(calls[1], ['invite', 'ana@test.com', REDIRECT]);
});
