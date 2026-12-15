import type { RequestHandler } from 'express';
import type { Role } from '@vr/shared';
import { SESSION_COOKIE, type TokenClaims } from './auth.types';

const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Please sign in' } };
const forbidden = { error: { code: 'FORBIDDEN', message: "You don't have access to this" } };

/**
 * Allows the request only with a valid session cookie whose role is listed.
 * ADMIN passes every check. Sets req.user.
 */
export function requireRole(
  deps: { verifyToken(token: string): Pick<TokenClaims, 'sub' | 'role'> & { name?: string } },
  ...roles: Role[]
): RequestHandler {
  return (req, res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || token === '') {
      res.status(401).json(unauthenticated);
      return;
    }
    let claims: { sub: string; role: Role; name?: string };
    try {
      claims = deps.verifyToken(token);
    } catch {
      res.status(401).json(unauthenticated);
      return;
    }
    if (claims.role !== 'ADMIN' && !roles.includes(claims.role)) {
      res.status(403).json(forbidden);
      return;
    }
    req.user = claims.name
      ? { id: claims.sub, role: claims.role, name: claims.name }
      : { id: claims.sub, role: claims.role };
    next();
  };
}
