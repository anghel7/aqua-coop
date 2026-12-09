import type { CanMatchFn } from '@angular/router';

const pendingGuard: CanMatchFn = () => {
  throw new Error('Pending: connect route guards to the authentication state.');
};

export const authenticatedGuard: CanMatchFn = pendingGuard;
export const guestGuard: CanMatchFn = pendingGuard;
export const permissionGuard: CanMatchFn = pendingGuard;
