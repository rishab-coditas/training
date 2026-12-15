import type { Role } from '@vr/shared';
import { AppError } from '../../lib/errors';

export type { Role };

export const SESSION_COOKIE = 'vr_session';
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;
export const STAFF_TOKEN_SECONDS = 12 * 3600;
export const KIOSK_TOKEN_SECONDS = 30 * 24 * 3600;

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  active: boolean;
  failedLogins: number;
  lockedUntil: Date | null;
}

export interface PublicUser {
  id: string;
  name: string;
  role: Role;
}

export interface TokenClaims {
  sub: string;
  role: Role;
  name?: string;
  iat: number;
  exp: number;
}

export class InvalidCredentialsError extends AppError {
  constructor() {
    super(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
}

export class AccountLockedError extends AppError {
  constructor() {
    super(423, 'LOCKED', `Account locked, try again in ${LOCKOUT_MINUTES} minutes`);
  }
}

export class UserNotFoundError extends AppError {
  constructor() {
    super(404, 'USER_NOT_FOUND', 'User not found');
  }
}

export class DuplicateUserError extends AppError {
  constructor() {
    super(409, 'DUPLICATE_USER', 'A user with this email already exists');
  }
}
