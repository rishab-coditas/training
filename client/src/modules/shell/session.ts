// Server-component helpers. Do not import this file from client components (it uses next/headers);
// client code imports `homeFor` from './roles'.
import { cookies } from 'next/headers';
import type { SessionUser } from './roles';

export { homeFor, hasRole } from './roles';
export type { SessionUser, Role } from './roles';

export const SESSION_COOKIE = 'vr_session';

/** Where the Next server reaches Express directly (same default as next.config.ts). */
const apiUrl = () => process.env.API_URL ?? 'http://localhost:4000';

/**
 * The current user for a server component, or null when there is no valid session.
 * Forwards the session cookie to `GET /api/auth/me`.
 */
export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${apiUrl()}/api/auth/me`, {
      headers: { Cookie: `${SESSION_COOKIE}=${token}`, Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { user?: SessionUser } | SessionUser | null;
    const user = body && 'user' in body ? body.user : (body as SessionUser | null);
    return user && typeof user.role === 'string' ? user : null;
  } catch {
    return null;
  }
}
