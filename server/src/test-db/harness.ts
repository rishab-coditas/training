/**
 * Harness for database tests (*.db.test.ts), run with `npm run test:db`.
 *
 * Builds the real container and Express app against TEST_DATABASE_URL, with a clock the test
 * controls. It refuses any database whose name doesn't end in `_test`, so it can never wipe
 * the development or production data.
 */
import pino from 'pino';
import request from 'supertest';
import type { Express } from 'express';
import { createPrismaClient } from '../lib/prisma';
import { createApp } from '../app';
import { createContainer } from '../container';
import type { Env } from '../config/env';
import type { Role } from '@vr/shared';
import { testDatabaseUrl } from './url';

export interface TestClock {
  now(): Date;
  set(iso: string): void;
}

export function createTestClock(iso: string): TestClock {
  let t = new Date(iso);
  return { now: () => new Date(t), set: (next) => (t = new Date(next)) };
}

const ADMIN = { email: 'admin@test.local', password: 'admin-password-123' };

export async function createTestStack(clockStart: string) {
  const databaseUrl = testDatabaseUrl();
  const prisma = createPrismaClient(databaseUrl);
  const clock = createTestClock(clockStart);
  const logger = pino({ level: 'silent' });
  const env: Env = {
    NODE_ENV: 'test',
    PORT: 0,
    LOG_LEVEL: 'silent',
    DATABASE_URL: databaseUrl,
    AUTH_SECRET: 'a'.repeat(40),
    INVITE_SECRET: 'b'.repeat(40),
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD: ADMIN.password,
  };
  const container = createContainer({ prisma, env, logger, clock });
  const app: Express = createApp({
    logger,
    clock,
    logRequests: false,
    checkDb: async () => true,
    mount: container.mount,
  });

  /** Deletes every row, children first. Only ever runs against a *_test database. */
  async function reset() {
    await prisma.cardAssignment.deleteMany();
    await prisma.candidate.updateMany({ data: { visitId: null } }); // Candidate ↔ Visit point at each other
    await prisma.visit.deleteMany();
    await prisma.interviewRound.deleteMany();
    await prisma.candidate.deleteMany();
    await prisma.importBatch.deleteMany();
    await prisma.card.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.setting.deleteMany();
    await prisma.user.deleteMany();
    await container.auth.seedAdmin(ADMIN.email, ADMIN.password);
  }

  /** Logs in and returns an agent that carries the session cookie. */
  async function login(email: string, password: string) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    if (res.status !== 200) throw new Error(`login ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
    return agent;
  }

  /** Creates a user through the admin API and returns a logged-in agent for it. */
  async function userAgent(role: Role) {
    const admin = await login(ADMIN.email, ADMIN.password);
    const email = `${role.toLowerCase()}@test.local`;
    const password = `${role.toLowerCase()}-password-123`;
    const res = await admin.post('/api/auth/users').send({ name: `Test ${role}`, email, role, password });
    if (res.status !== 201 && res.status !== 200) {
      throw new Error(`create ${role} failed: ${res.status} ${JSON.stringify(res.body)}`);
    }
    return login(email, password);
  }

  return {
    prisma,
    clock,
    container,
    app,
    reset,
    login,
    userAgent,
    adminLogin: () => login(ADMIN.email, ADMIN.password),
  };
}
