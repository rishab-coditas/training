import type { Request, RequestHandler } from 'express';
import type { Role } from '@vr/shared';
import type { z } from 'zod';
import type { Actor } from './types';

/** Parses with zod; a failure throws ZodError, which the error handler maps to 422 VALIDATION. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  return schema.parse(data);
}

/** The signed-in user as an Actor. requireRole guarantees req.user on protected routes. */
export function actorOf(req: Request): Actor {
  if (!req.user) throw new Error('actorOf called on a route without requireRole');
  return { id: req.user.id, role: req.user.role, name: req.user.name };
}

/** Route guard factory, built once from the auth module and passed to every router. */
export type Guard = (...roles: Role[]) => RequestHandler;

/** First value of a route param or query string. */
export function str(v: unknown): string | undefined {
  if (Array.isArray(v)) return str(v[0]);
  return typeof v === 'string' ? v : undefined;
}
