import type { RoleCode } from '../../core/auth/auth.models';

export interface UserListItem {
  id: string;
  fullName: string;
  email: string;
  role: RoleCode;
  active: boolean;
  invitationPending: boolean;
  lastSignIn: string;
}

export interface NewUser {
  email: string;
  fullName: string;
  role: RoleCode;
}

export interface UserPermission {
  permissionId: number;
  code: string;
  description: string;
  module: string;
  inheritedFromRole: boolean;
  adjustment: 'grant' | 'revoke' | 'none';
  effective: boolean;
}

export type OperationResult<T = void> =
  | { ok: true; value: T }
  | { ok: false; message: string };
