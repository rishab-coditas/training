import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { signInviteToken, verifyInviteToken } from '../verification.token';
import { createVerificationService } from '../verification.service';

const SECRET = 'a'.repeat(32);
const TODAY = '2026-12-15';

describe('R1/R2 invite token', () => {
  it('round-trips', () => {
    const t = signInviteToken({ candidateExternalId: 'CAND-1', interviewDate: TODAY }, SECRET);
    expect(verifyInviteToken(t, SECRET, TODAY)).toEqual({ ok: true, candidateExternalId: 'CAND-1' });
  });

  it('holds no personal data', () => {
    const t = signInviteToken({ candidateExternalId: 'CAND-1', interviewDate: TODAY }, SECRET);
    const payload = JSON.parse(Buffer.from(t.split('.')[0], 'base64url').toString());
    expect(Object.keys(payload).sort()).toEqual(['cid', 'd', 'v']);
  });

  it('rejects a tampered payload', () => {
    const t = signInviteToken({ candidateExternalId: 'CAND-1', interviewDate: TODAY }, SECRET);
    const forged =
      Buffer.from(JSON.stringify({ v: 1, cid: 'CAND-2', d: TODAY })).toString('base64url') + '.' + t.split('.')[1];
    expect(verifyInviteToken(forged, SECRET, TODAY)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
  });

  it('rejects a token signed with another secret', () => {
    const t = signInviteToken({ candidateExternalId: 'CAND-1', interviewDate: TODAY }, 'b'.repeat(32));
    expect(verifyInviteToken(t, SECRET, TODAY)).toMatchObject({ ok: false, reason: 'BAD_SIGNATURE' });
  });

  it('is only valid on the interview date', () => {
    const t = signInviteToken({ candidateExternalId: 'CAND-1', interviewDate: '2026-12-14' }, SECRET);
    expect(verifyInviteToken(t, SECRET, TODAY)).toMatchObject({ ok: false, reason: 'WRONG_DATE' });
  });

  it.each(['', 'abc', 'a.b.c', '!!!.???'])('rejects malformed input %j', (bad) => {
    expect(verifyInviteToken(bad, SECRET, TODAY)).toMatchObject({ ok: false, reason: 'MALFORMED' });
  });

  it('rejects an unknown version', () => {
    const payload = Buffer.from(JSON.stringify({ v: 2, cid: 'CAND-1', d: TODAY })).toString('base64url');
    const sig = createHmac('sha256', SECRET).update(payload).digest('base64url');
    expect(verifyInviteToken(`${payload}.${sig}`, SECRET, TODAY)).toMatchObject({
      ok: false,
      reason: 'UNSUPPORTED_VERSION',
    });
  });
});

describe('verification service', () => {
  let now = new Date('2026-12-15T05:00:00Z'); // 10:30 IST
  const kiosk = { id: 'k1', role: 'KIOSK' as const };
  const reception = { id: 'r1', role: 'RECEPTION' as const };

  function makeDeps(candidate: any = { id: 'c1', externalId: 'CAND-1', status: 'SCHEDULED', interviewDate: TODAY }) {
    const interviews = {
      findByExternalId: vi.fn(async (id: string) => (candidate && candidate.externalId === id ? candidate : null)),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const notifications = { notify: vi.fn(async () => ({})) };
    const service = createVerificationService({
      interviews,
      audit,
      notifications,
      secret: SECRET,
      settings: { getAll: async () => ({ timezone: 'Asia/Kolkata' }) },
      clock: { now: () => now },
    });
    return { service, interviews, audit, notifications };
  }

  beforeEach(() => (now = new Date('2026-12-15T05:00:00Z')));

  const token = (cid = 'CAND-1', d = TODAY) => signInviteToken({ candidateExternalId: cid, interviewDate: d }, SECRET);

  it('verifies a valid QR for a scheduled candidate and audits it (R3)', async () => {
    const d = makeDeps();
    const r = await d.service.verifyQr(token(), kiosk);
    expect(r).toMatchObject({ ok: true, candidate: { id: 'c1' } });
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'CANDIDATE_VERIFIED_QR' }));
  });

  it('uses the local date: 19:00 UTC on the 14th is already the 15th in IST (R3)', async () => {
    now = new Date('2026-12-14T19:00:00Z'); // 00:30 IST on the 15th
    const d = makeDeps();
    expect((await d.service.verifyQr(token(), kiosk)).ok).toBe(true);
  });

  it('sends the candidate to reception when not found, and alerts reception (R3)', async () => {
    const d = makeDeps(null);
    const r = await d.service.verifyQr(token(), kiosk);
    expect(r).toEqual({ ok: false, reason: 'NOT_FOUND', nextStep: 'GO_TO_RECEPTION' });
    expect(d.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'VERIFICATION_FAILED', audienceRoles: ['RECEPTION'] }),
    );
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'VERIFICATION_FAILED' }));
  });

  it.each([
    ['NO_SHOW', 'NOT_EXPECTED'],
    ['CANCELLED', 'NOT_EXPECTED'],
    ['CHECKED_IN', 'ALREADY_CHECKED_IN'],
  ])('candidate status %s → %s', async (status, reason) => {
    const d = makeDeps({ id: 'c1', externalId: 'CAND-1', status, interviewDate: TODAY });
    expect(await d.service.verifyQr(token(), kiosk)).toMatchObject({ ok: false, reason });
  });

  it('accepts an approved walk-in (R3)', async () => {
    const d = makeDeps({ id: 'c9', externalId: 'WALKIN-20261215-1', status: 'WALK_IN_APPROVED', interviewDate: TODAY });
    expect((await d.service.verifyQr(token('WALKIN-20261215-1'), kiosk)).ok).toBe(true);
  });

  it('locks a kiosk out for 1 min after 5 failures within 1 min (R4)', async () => {
    const d = makeDeps();
    for (let i = 0; i < 5; i++) await d.service.verifyQr('garbage', kiosk);
    expect(await d.service.verifyQr(token(), kiosk)).toMatchObject({ ok: false, reason: 'TOO_MANY_ATTEMPTS' });
    now = new Date(now.getTime() + 61_000);
    expect((await d.service.verifyQr(token(), kiosk)).ok).toBe(true);
  });

  it('photo ID: reception only, stores only the last 4 characters (R5)', async () => {
    const d = makeDeps();
    await expect(d.service.verifyPhotoId({ candidateId: 'c1', idType: 'PAN', idLast4: '234F' }, kiosk)).rejects.toThrow(
      /forbidden/i,
    );
    const r = await d.service.verifyPhotoId({ candidateId: 'c1', idType: 'PAN', idLast4: 'ABCDE1234F' }, reception);
    expect(r).toEqual({ ok: true, method: 'PHOTO_ID' });
    const details = JSON.stringify(d.audit.record.mock.calls.at(-1));
    expect(details).toContain('CANDIDATE_VERIFIED_PHOTO_ID');
    expect(details).toContain('234F');
    expect(details).not.toContain('ABCDE');
  });

  it('rejects an unknown ID type (R5)', async () => {
    const d = makeDeps();
    await expect(
      d.service.verifyPhotoId({ candidateId: 'c1', idType: 'LIBRARY_CARD' as any, idLast4: '1234' }, reception),
    ).rejects.toThrow();
  });
});
