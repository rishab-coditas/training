import { homeFor, type SessionUser } from '@/modules/shell/roles';

/** Where `/` sends a visitor: their role's home page, or the login page. */
export function resolveHome(session: Pick<SessionUser, 'role'> | null): string {
  return session ? homeFor(session.role) : '/login';
}
