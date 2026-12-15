import { Router } from 'express';
import { z } from 'zod';
import { ROLES } from '@vr/shared';
import { actorOf, parse, type Guard } from '../../lib/http';
import type { AuthService } from './auth.service';
import { KIOSK_TOKEN_SECONDS, SESSION_COOKIE, STAFF_TOKEN_SECONDS } from './auth.types';

const loginSchema = z.object({ email: z.string().min(1), password: z.string().min(1) });
const createSchema = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
  role: z.enum(ROLES),
  password: z.string().min(12),
});
const updateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  role: z.enum(ROLES).optional(),
  active: z.boolean().optional(),
  password: z.string().min(12).optional(),
});

export function createAuthRouter(deps: { auth: AuthService; guard: Guard; secureCookies: boolean }) {
  const { auth, guard } = deps;
  const r = Router();

  r.post('/login', async (req, res) => {
    const body = parse(loginSchema, req.body);
    const { token, user } = await auth.login(body.email, body.password);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: deps.secureCookies,
      path: '/',
      maxAge: (user.role === 'KIOSK' ? KIOSK_TOKEN_SECONDS : STAFF_TOKEN_SECONDS) * 1000,
    });
    res.json({ user });
  });

  r.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.status(204).end();
  });

  r.get('/me', guard('ADMIN', 'RECEPTION', 'TA', 'INTERVIEWER', 'KIOSK'), (req, res) => {
    res.json({ user: req.user });
  });

  r.get('/users', guard('ADMIN'), async (_req, res) => {
    res.json({ users: await auth.listUsers() });
  });

  r.post('/users', guard('ADMIN'), async (req, res) => {
    res.status(201).json({ user: await auth.createUser(parse(createSchema, req.body), actorOf(req)) });
  });

  r.patch('/users/:id', guard('ADMIN'), async (req, res) => {
    res.json({ user: await auth.updateUser(String(req.params.id), parse(updateSchema, req.body), actorOf(req)) });
  });

  return r;
}
