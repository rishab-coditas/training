import { createHmac, timingSafeEqual } from 'node:crypto';

export type TokenFailure = 'MALFORMED' | 'BAD_SIGNATURE' | 'WRONG_DATE' | 'UNSUPPORTED_VERSION';
export type TokenResult = { ok: true; candidateExternalId: string } | { ok: false; reason: TokenFailure };

const B64URL = /^[A-Za-z0-9_-]+$/;
const sign = (payload: string, secret: string) => createHmac('sha256', secret).update(payload).digest('base64url');

/** base64url(JSON {v,cid,d}) + "." + base64url(HMAC-SHA256). No personal data in the payload. */
export function signInviteToken(input: { candidateExternalId: string; interviewDate: string }, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({ v: 1, cid: input.candidateExternalId, d: input.interviewDate }),
  ).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyInviteToken(token: string, secret: string, today: string): TokenResult {
  const parts = String(token ?? '')
    .trim()
    .split('.');
  if (parts.length !== 2) return { ok: false, reason: 'MALFORMED' };
  const [payload, sig] = parts as [string, string];
  if (!B64URL.test(payload) || !B64URL.test(sig)) return { ok: false, reason: 'MALFORMED' };

  let data: { v?: unknown; cid?: unknown; d?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (!data || typeof data !== 'object') return { ok: false, reason: 'MALFORMED' };

  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given))
    return { ok: false, reason: 'BAD_SIGNATURE' };

  if (data.v !== 1) return { ok: false, reason: 'UNSUPPORTED_VERSION' };
  if (typeof data.cid !== 'string' || typeof data.d !== 'string') return { ok: false, reason: 'MALFORMED' };
  if (data.d !== today) return { ok: false, reason: 'WRONG_DATE' };
  return { ok: true, candidateExternalId: data.cid };
}
