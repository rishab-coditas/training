// Pure role helpers, safe to import from client components (no next/headers).
import type { Role } from '@vr/shared';

export type { Role };

/** The signed-in user as returned by `POST /api/auth/login` and `GET /api/auth/me`. */
export interface SessionUser {
  id: string;
  name: string;
  role: Role;
}

const HOME: Record<Role, string> = {
  KIOSK: '/kiosk',
  RECEPTION: '/reception',
  TA: '/ta',
  INTERVIEWER: '/ta/rounds',
  ADMIN: '/admin',
};

/** Landing page for a role. Unknown roles go back to the login page. */
export function homeFor(role: Role): string {
  return HOME[role] ?? '/login';
}

/** ADMIN may open every page; everyone else needs a listed role. */
export function hasRole(user: Pick<SessionUser, 'role'>, roles: readonly Role[]): boolean {
  return user.role === 'ADMIN' || roles.includes(user.role);
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  RECEPTION: 'Reception',
  TA: 'Talent acquisition',
  INTERVIEWER: 'Interviewer',
  KIOSK: 'Kiosk',
};
