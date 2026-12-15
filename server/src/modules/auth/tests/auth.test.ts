import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createAuthService } from '../auth.service';
import { requireRole } from '../auth.middleware';
import { hashPassword, verifyPassword } from '../password';
import { InvalidCredentialsError, AccountLockedError } from '../auth.types';

const SECRET = 'test-secret-32-bytes-long-xxxxxxx';
const T0 = new Date('2026-12-15T09:00:00Z');

function makeDeps(userOverrides: Record<string, unknown> = {}) {
  const user = {
    id: 'u1',
    name: 'Riya',
    email: 'riya@example.com',
    passwordHash: '',
    role: 'RECEPTION',
    active: true,
    failedLogins: 0,
    lockedUntil: null as Date | null,
    ...userOverrides,
  };
  const usersRepo = {
    findByEmail: vi.fn(async (email: string) => (email.toLowerCase() === user.email ? user : null)),
    recordFailedLogin: vi.fn(async (_id: string, failedLogins: number, lockedUntil: Date | null) => {
      user.failedLogins = failedLogins;
      user.lockedUntil = lockedUntil;
    }),
    resetFailedLogins: vi.fn(async () => {
      user.failedLogins = 0;
      user.lockedUntil = null;
    }),
  };
  const audit = { record: vi.fn(async () => undefined) };
  let now = T0;
  const clock = { now: () => now };
  const advance = (min: number) => (now = new Date(now.getTime() + min * 60_000));
  const service = createAuthService({ usersRepo, audit, clock, secret: SECRET });
  return { user, usersRepo, audit, service, advance };
}

describe('R1 password hashing', () => {
  it('hashes and verifies; the hash is not the plain text', async () => {
    const h = await hashPassword('s3cret!');
    expect(h).not.toContain('s3cret!');
    expect(await verifyPassword(h, 's3cret!')).toBe(true);
    expect(await verifyPassword(h, 'wrong')).toBe(false);
  });
});

describe('login', () => {
  let d: ReturnType<typeof makeDeps>;
  beforeEach(async () => {
    d = makeDeps();
    d.user.passwordHash = await hashPassword('right-pass');
  });

  it('returns a token and a safe user on success (R2)', async () => {
    const res = await d.service.login('Riya@Example.com', 'right-pass');
    expect(res.token).toEqual(expect.any(String));
    expect(res.user).toEqual({ id: 'u1', name: 'Riya', role: 'RECEPTION' });
    expect(res.user).not.toHaveProperty('passwordHash');
  });

  it('throws the same error for an unknown email and a wrong password (R2)', async () => {
    const a = await d.service.login('nobody@example.com', 'x').catch((e) => e);
    const b = await d.service.login('riya@example.com', 'wrong').catch((e) => e);
    expect(a).toBeInstanceOf(InvalidCredentialsError);
    expect(b).toBeInstanceOf(InvalidCredentialsError);
    expect(a.message).toBe(b.message);
  });

  it('rejects an inactive user (R2)', async () => {
    d.user.active = false;
    await expect(d.service.login('riya@example.com', 'right-pass')).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('locks for 15 min after 5 failures, even with the right password (R3)', async () => {
    for (let i = 0; i < 5; i++) await d.service.login('riya@example.com', 'wrong').catch(() => undefined);
    await expect(d.service.login('riya@example.com', 'right-pass')).rejects.toBeInstanceOf(AccountLockedError);
    d.advance(16);
    await expect(d.service.login('riya@example.com', 'right-pass')).resolves.toHaveProperty('token');
    expect(d.usersRepo.resetFailedLogins).toHaveBeenCalled();
  });

  it('writes audit entries without the password (R7)', async () => {
    await d.service.login('riya@example.com', 'wrong').catch(() => undefined);
    await d.service.login('riya@example.com', 'right-pass');
    const details = JSON.stringify(d.audit.record.mock.calls);
    expect(details).toContain('LOGIN_FAILED');
    expect(details).toContain('LOGIN_SUCCEEDED');
    expect(details).not.toContain('right-pass');
    expect(details).not.toContain('wrong');
  });

  it('kiosk tokens live 30 days and staff tokens 12 h (R4)', async () => {
    const staff = await d.service.login('riya@example.com', 'right-pass');
    const staffClaims = d.service.verifyToken(staff.token);
    expect(staffClaims.exp - staffClaims.iat).toBe(12 * 3600);

    const k = makeDeps({ role: 'KIOSK' });
    k.user.passwordHash = await hashPassword('kiosk-pass');
    const kiosk = await k.service.login('riya@example.com', 'kiosk-pass');
    const kioskClaims = k.service.verifyToken(kiosk.token);
    expect(kioskClaims.exp - kioskClaims.iat).toBe(30 * 24 * 3600);
  });
});

describe('R5 requireRole middleware', () => {
  const verifyToken = vi.fn();
  const run = (roles: string[], cookie?: string) => {
    const req: any = { cookies: cookie ? { vr_session: cookie } : {} };
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    const next = vi.fn();
    requireRole({ verifyToken }, ...(roles as any))(req, res, next);
    return { req, res, next };
  };

  beforeEach(() => {
    verifyToken.mockReset();
  });

  it('401 without a cookie', () => {
    const { res, next } = run(['RECEPTION']);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('401 when the token is invalid or expired', () => {
    verifyToken.mockImplementation(() => {
      throw new Error('jwt expired');
    });
    expect(run(['RECEPTION'], 'bad').res.status).toHaveBeenCalledWith(401);
  });

  it('403 when the role is not allowed', () => {
    verifyToken.mockReturnValue({ sub: 'u2', role: 'KIOSK' });
    expect(run(['RECEPTION'], 'tok').res.status).toHaveBeenCalledWith(403);
  });

  it('passes and sets req.user when the role matches', () => {
    verifyToken.mockReturnValue({ sub: 'u1', role: 'RECEPTION' });
    const { req, next } = run(['RECEPTION', 'TA'], 'tok');
    expect(next).toHaveBeenCalled();
    expect(req.user).toEqual({ id: 'u1', role: 'RECEPTION' });
  });

  it('ADMIN passes any role check', () => {
    verifyToken.mockReturnValue({ sub: 'a1', role: 'ADMIN' });
    expect(run(['TA'], 'tok').next).toHaveBeenCalled();
  });
});
