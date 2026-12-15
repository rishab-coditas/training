import jwt from 'jsonwebtoken';
import { ROLES, type Role } from '@vr/shared';
import type { Actor, Clock } from '../../lib/types';
import { ForbiddenError } from '../../lib/errors';
import type { AuditRecorder } from '../audit/audit.types';
import { hashPassword, verifyPassword } from './password';
import {
  AccountLockedError,
  DuplicateUserError,
  InvalidCredentialsError,
  KIOSK_TOKEN_SECONDS,
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  STAFF_TOKEN_SECONDS,
  UserNotFoundError,
  type PublicUser,
  type TokenClaims,
  type UserRecord,
} from './auth.types';

export interface UsersRepo {
  /** role is read back as text from the database and checked before use. */
  findByEmail(email: string): Promise<(Omit<UserRecord, 'role'> & { role: string }) | null>;
  findById?(id: string): Promise<UserRecord | null>;
  recordFailedLogin(id: string, failedLogins: number, lockedUntil: Date | null): Promise<void>;
  resetFailedLogins(id: string): Promise<void>;
  create?(u: Omit<UserRecord, 'id' | 'failedLogins' | 'lockedUntil'>): Promise<UserRecord>;
  update?(id: string, patch: Partial<Omit<UserRecord, 'id'>>): Promise<UserRecord>;
  list?(): Promise<UserRecord[]>;
  count?(): Promise<number>;
}

const toPublic = (u: UserRecord): PublicUser => ({ id: u.id, name: u.name, role: u.role });

export function createAuthService(deps: { usersRepo: UsersRepo; audit: AuditRecorder; clock: Clock; secret: string }) {
  const { usersRepo, audit, clock, secret } = deps;
  const nowSeconds = () => Math.floor(clock.now().getTime() / 1000);

  function signToken(u: UserRecord): string {
    const iat = nowSeconds();
    return jwt.sign({ sub: u.id, role: u.role, name: u.name, iat }, secret, {
      algorithm: 'HS256',
      expiresIn: u.role === 'KIOSK' ? KIOSK_TOKEN_SECONDS : STAFF_TOKEN_SECONDS,
    });
  }

  function verifyToken(token: string): TokenClaims {
    return jwt.verify(token, secret, { algorithms: ['HS256'], clockTimestamp: nowSeconds() }) as TokenClaims;
  }

  async function login(email: string, password: string): Promise<{ token: string; user: PublicUser }> {
    const stored = await usersRepo.findByEmail(email.trim().toLowerCase());
    const user =
      stored && (ROLES as readonly string[]).includes(stored.role)
        ? ({ ...stored, role: stored.role as Role } as UserRecord)
        : null;
    if (!user || !user.active) {
      // Same work and same error as a wrong password: no user enumeration.
      await verifyPassword('', password);
      throw new InvalidCredentialsError();
    }

    const now = clock.now();
    const lockActive = user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime();
    if (lockActive) throw new AccountLockedError();
    const lockExpired = user.lockedUntil !== null && !lockActive;

    const ok = await verifyPassword(user.passwordHash, password);
    const actor: Actor = { id: user.id, role: user.role };

    if (!ok) {
      const failed = (lockExpired ? 0 : user.failedLogins) + 1;
      const lockedUntil = failed >= MAX_FAILED_LOGINS ? new Date(now.getTime() + LOCKOUT_MINUTES * 60_000) : null;
      await usersRepo.recordFailedLogin(user.id, failed, lockedUntil);
      await audit.record({
        actor,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        details: { attempt: failed, reason: 'BAD_PASSWORD' },
      });
      if (lockedUntil) {
        await audit.record({
          actor,
          action: 'ACCOUNT_LOCKED',
          entityType: 'User',
          entityId: user.id,
          details: { minutes: LOCKOUT_MINUTES },
        });
      }
      throw new InvalidCredentialsError();
    }

    if (user.failedLogins > 0 || user.lockedUntil) await usersRepo.resetFailedLogins(user.id);
    await audit.record({ actor, action: 'LOGIN_SUCCEEDED', entityType: 'User', entityId: user.id, details: {} });
    return { token: signToken(user), user: toPublic(user) };
  }

  function requireRepo<K extends keyof UsersRepo>(k: K): NonNullable<UsersRepo[K]> {
    const fn = usersRepo[k];
    if (!fn) throw new Error(`usersRepo.${String(k)} not provided`);
    return fn as NonNullable<UsersRepo[K]>;
  }

  async function createUser(
    input: { name: string; email: string; role: Role; password: string },
    actor: Actor,
  ): Promise<PublicUser> {
    const email = input.email.trim().toLowerCase();
    if (await usersRepo.findByEmail(email)) throw new DuplicateUserError();
    const created = await requireRepo('create')({
      name: input.name,
      email,
      role: input.role,
      active: true,
      passwordHash: await hashPassword(input.password),
    });
    await audit.record({
      actor,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      details: { email, role: input.role },
    });
    return toPublic(created);
  }

  async function updateUser(
    id: string,
    patch: { name?: string; role?: Role; active?: boolean; password?: string },
    actor: Actor,
  ): Promise<PublicUser> {
    const existing = await requireRepo('findById')(id);
    if (!existing) throw new UserNotFoundError();
    if (actor.id === id && patch.active === false) throw new ForbiddenError('You cannot deactivate your own account');
    const data: Partial<Omit<UserRecord, 'id'>> = {};
    if (patch.name !== undefined) data.name = patch.name;
    if (patch.role !== undefined) data.role = patch.role;
    if (patch.active !== undefined) data.active = patch.active;
    if (patch.password !== undefined) {
      data.passwordHash = await hashPassword(patch.password);
      data.failedLogins = 0;
      data.lockedUntil = null;
    }
    const updated = await requireRepo('update')(id, data);
    await audit.record({
      actor,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: id,
      details: { changed: Object.keys(patch), passwordReset: patch.password !== undefined },
    });
    return toPublic(updated);
  }

  async function listUsers() {
    const users = await requireRepo('list')();
    return users.map((u) => ({ ...toPublic(u), email: u.email, active: u.active }));
  }

  /** R8: first start with an empty users table creates an ADMIN from env. */
  async function seedAdmin(email: string | undefined, password: string | undefined): Promise<boolean> {
    if (!email || !password) return false;
    if ((await requireRepo('count')()) > 0) return false;
    await createUser({ name: 'Administrator', email, role: 'ADMIN', password }, { id: null, role: 'SYSTEM' });
    return true;
  }

  return { login, verifyToken, createUser, updateUser, listUsers, seedAdmin };
}

export type AuthService = ReturnType<typeof createAuthService>;
