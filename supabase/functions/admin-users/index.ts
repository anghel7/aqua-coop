// Connects the rules in handler.ts with the real Supabase project.
import { createClient } from '@supabase/supabase-js';
import { type Dependencies, handle } from './handler.ts';

const BANNED = '876000h'; // 100 years: Supabase has no permanent ban
const UNIQUE_VIOLATION = '23505';

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function connect(keysVariable: string) {
  const key: string = JSON.parse(env(keysVariable))['default'];
  return createClient(env('SUPABASE_URL'), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const publicClient = connect('SUPABASE_PUBLISHABLE_KEYS');
const adminClient = connect('SUPABASE_SECRET_KEYS'); // skips RLS: only used after the checks in handler.ts

interface ProfileRow {
  active: boolean;
  password_set: boolean;
  roles: { code: string };
}

async function readProfile(id: string): Promise<ProfileRow | null> {
  const { data, error } = await adminClient
    .from('profiles')
    .select('active, password_set, roles!inner(code)')
    .eq('id', id)
    .maybeSingle<ProfileRow>();
  if (error) throw error;
  return data;
}

/** Leaves the cause in the function log; the person only sees a general message. */
function logError(operation: string, error: { code?: string; message: string }) {
  console.error(`admin-users ${operation}`, error.code, error.message);
}

const deps: Dependencies = {
  appUrl: env('APP_URL'),

  async getCaller(jwt) {
    const { data, error } = await publicClient.auth.getUser(jwt);
    if (error) {
      if (error.status && error.status < 500) return null;
      throw error;
    }
    const profile = await readProfile(data.user.id);
    return {
      id: data.user.id,
      isSuperAdmin: profile?.active === true && profile.roles.code === 'super_admin',
    };
  },

  admin: {
    async staffEmailExists(email) {
      const { data, error } = await adminClient.rpc('staff_email_exists', { p_email: email });
      if (error) throw error;
      return data === true;
    },

    async invite(email, redirectTo) {
      const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, { redirectTo });
      if (!error) return { id: data.user.id };
      if (error.code === 'email_exists') return { error: 'email_exists' };
      logError('invite', error);
      return { error: 'internal_error' };
    },

    async createProfile(id, fullName, roleCode) {
      const role = await adminClient
        .from('roles')
        .select('id')
        .eq('code', roleCode)
        .single<{ id: number }>();
      if (role.error) {
        logError('createProfile', role.error);
        return 'internal_error';
      }
      const { error } = await adminClient
        .from('profiles')
        .insert({ id, full_name: fullName, role_id: role.data.id });
      if (!error) return 'ok';
      if (error.code === UNIQUE_VIOLATION) return 'already_exists';
      logError('createProfile', error);
      return 'internal_error';
    },

    async getUser(id) {
      const profile = await readProfile(id);
      if (!profile) return null;
      const { data, error } = await adminClient.auth.admin.getUserById(id);
      if (error) throw error;
      return {
        email: data.user.email ?? '',
        active: profile.active,
        passwordSet: profile.password_set,
      };
    },

    async setProfileActive(id, active) {
      const { error } = await adminClient.from('profiles').update({ active }).eq('id', id);
      if (!error) return 'ok';
      if (error.message.includes('last_super_admin_required')) return 'last_super_admin';
      logError('setProfileActive', error);
      return 'internal_error';
    },

    async setBanned(id, banned) {
      const { error } = await adminClient.auth.admin.updateUserById(id, {
        ban_duration: banned ? BANNED : 'none',
      });
      if (error) logError('setBanned', error);
      return !error;
    },

    async sendRecovery(email, redirectTo) {
      const { error } = await publicClient.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) logError('sendRecovery', error);
      return !error;
    },
  },
};

Deno.serve((req) => handle(req, deps));
