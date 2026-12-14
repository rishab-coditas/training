import { describe, it, expect } from 'vitest';
import { loadEnv, EnvError } from './env';

const valid = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  AUTH_SECRET: 'a'.repeat(32),
  INVITE_SECRET: 'b'.repeat(32),
};

describe('loadEnv', () => {
  it('applies defaults', () => {
    expect(loadEnv(valid)).toMatchObject({ NODE_ENV: 'development', PORT: 4000, LOG_LEVEL: 'info' });
  });

  it('refuses short secrets and a bad database URL, listing every problem', () => {
    const err = (() => {
      try {
        loadEnv({ DATABASE_URL: 'mysql://x', AUTH_SECRET: 'short', INVITE_SECRET: 'short' });
      } catch (e) {
        return e as EnvError;
      }
    })();
    expect(err).toBeInstanceOf(EnvError);
    expect(err!.problems.join('\n')).toMatch(/DATABASE_URL/);
    expect(err!.problems.join('\n')).toMatch(/AUTH_SECRET/);
    expect(err!.problems.join('\n')).toMatch(/INVITE_SECRET/);
  });

  it('treats blank admin variables (as Docker Compose passes them) as not set', () => {
    const env = loadEnv({ ...valid, ADMIN_EMAIL: '', ADMIN_PASSWORD: ' ' });
    expect(env.ADMIN_EMAIL).toBeUndefined();
    expect(env.ADMIN_PASSWORD).toBeUndefined();
  });

  it('refuses a short admin password when one is given', () => {
    expect(() => loadEnv({ ...valid, ADMIN_PASSWORD: 'short' })).toThrow(/ADMIN_PASSWORD/);
  });

  it('refuses the same secret for auth and invites', () => {
    expect(() => loadEnv({ ...valid, INVITE_SECRET: valid.AUTH_SECRET })).toThrow(/must differ/);
  });
});
