export interface AuthError {
  code?: string;
  message: string;
  status?: number;
}

export interface DataError {
  code?: string;
  message: string;
}

export function translateAuthError(_error: AuthError): string {
  throw new Error('Pending: implement authentication error translation.');
}

export function translateDataError(_error: DataError): string {
  throw new Error('Pending: implement data error translation.');
}
