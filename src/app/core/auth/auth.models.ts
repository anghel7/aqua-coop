export type RoleCode = 'super_admin' | 'cajero';

export type PermissionCode = string;

export interface UserProfile {
  id: string;
  fullName: string;
  role: RoleCode;
  active: boolean;
}

export type AuthResult =
  | { ok: true }
  | { ok: false; message: string };
