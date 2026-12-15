import { AppError, ForbiddenError } from '../../lib/errors';
import type { Actor, Clock } from '../../lib/types';
import { localDate } from '../../lib/time';
import type { AuditRecorder } from '../audit/audit.types';
import type { Notifier } from '../notifications/notifications.types';
import { generateInviteQr } from './verification.qr';
import { verifyInviteToken, type TokenFailure } from './verification.token';

export const ID_TYPES = ['AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE', 'OTHER'] as const;
export type IdType = (typeof ID_TYPES)[number];

export type QrFailure = TokenFailure | 'NOT_FOUND' | 'NOT_EXPECTED' | 'ALREADY_CHECKED_IN' | 'TOO_MANY_ATTEMPTS';

export interface VerifiableCandidate {
  id: string;
  externalId: string;
  status: string;
  interviewDate?: Date | string;
  fullName?: string;
}

export type QrResult<C> = { ok: true; candidate: C } | { ok: false; reason: QrFailure; nextStep: 'GO_TO_RECEPTION' };

const MAX_FAILURES = 5;
const WINDOW_MS = 60_000;
const LOCK_MS = 60_000;

const ymdOf = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10));

export function createVerificationService<C extends VerifiableCandidate>(deps: {
  interviews: { findByExternalId(externalId: string): Promise<C | null> };
  audit: AuditRecorder;
  notifications: Pick<Notifier, 'notify'>;
  secret: string;
  settings: { getAll(): Promise<{ timezone: string }> };
  clock: Clock;
}) {
  const { interviews, audit, notifications, clock } = deps;
  const failures = new Map<string, number[]>();
  const lockedUntil = new Map<string, number>();

  const deviceOf = (actor: Actor) => actor.id ?? 'unknown';

  function isLocked(device: string, now: number) {
    const until = lockedUntil.get(device);
    if (until === undefined) return false;
    if (now < until) return true;
    lockedUntil.delete(device);
    failures.delete(device);
    return false;
  }

  function recordFailure(device: string, now: number) {
    const recent = (failures.get(device) ?? []).filter((t) => now - t < WINDOW_MS);
    recent.push(now);
    failures.set(device, recent);
    if (recent.length >= MAX_FAILURES) lockedUntil.set(device, now + LOCK_MS);
  }

  async function fail(reason: QrFailure, actor: Actor, candidateRef?: string): Promise<QrResult<C>> {
    const device = deviceOf(actor);
    recordFailure(device, clock.now().getTime());
    await audit.record({
      actor,
      action: 'VERIFICATION_FAILED',
      entityType: 'Candidate',
      entityId: candidateRef ?? null,
      details: { method: 'QR', reason, device },
    });
    await notifications.notify({
      type: 'VERIFICATION_FAILED',
      audienceRoles: ['RECEPTION'],
      entityKey: `kiosk:${device}:${reason}`,
      payload: { reason, device, candidateRef: candidateRef ?? null },
    });
    return { ok: false, reason, nextStep: 'GO_TO_RECEPTION' };
  }

  async function today() {
    const { timezone } = await deps.settings.getAll();
    return localDate(clock.now(), timezone);
  }

  async function verifyQr(token: string, actor: Actor): Promise<QrResult<C>> {
    const device = deviceOf(actor);
    if (isLocked(device, clock.now().getTime())) {
      return { ok: false, reason: 'TOO_MANY_ATTEMPTS', nextStep: 'GO_TO_RECEPTION' };
    }
    const date = await today();
    const t = verifyInviteToken(token, deps.secret, date);
    if (!t.ok) return fail(t.reason, actor);

    const candidate = await interviews.findByExternalId(t.candidateExternalId);
    if (!candidate) return fail('NOT_FOUND', actor, t.candidateExternalId);
    if (candidate.status === 'CHECKED_IN') return fail('ALREADY_CHECKED_IN', actor, candidate.externalId);
    const dueToday = !candidate.interviewDate || ymdOf(candidate.interviewDate) === date;
    if (!dueToday || (candidate.status !== 'SCHEDULED' && candidate.status !== 'WALK_IN_APPROVED')) {
      return fail('NOT_EXPECTED', actor, candidate.externalId);
    }

    await audit.record({
      actor,
      action: 'CANDIDATE_VERIFIED_QR',
      entityType: 'Candidate',
      entityId: candidate.id,
      details: { candidateRef: candidate.externalId, device },
    });
    return { ok: true, candidate };
  }

  async function verifyPhotoId(input: { candidateId: string; idType: IdType; idLast4: string }, actor: Actor) {
    if (actor.role !== 'RECEPTION' && actor.role !== 'ADMIN') {
      throw new ForbiddenError('Forbidden: only reception can check a photo ID');
    }
    if (!ID_TYPES.includes(input.idType)) {
      throw new AppError(422, 'VALIDATION', `ID type must be one of ${ID_TYPES.join(', ')}`, ['idType']);
    }
    const last4 = String(input.idLast4 ?? '')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(-4)
      .toUpperCase();
    if (last4.length !== 4) throw new AppError(422, 'VALIDATION', 'Enter the last 4 characters of the ID', ['idLast4']);

    await audit.record({
      actor,
      action: 'CANDIDATE_VERIFIED_PHOTO_ID',
      entityType: 'Candidate',
      entityId: input.candidateId,
      details: { idType: input.idType, idLast4: last4 },
    });
    return { ok: true as const, method: 'PHOTO_ID' as const };
  }

  function inviteFor(candidate: { externalId: string; interviewDate: Date | string }) {
    return generateInviteQr(
      { externalId: candidate.externalId, interviewDate: ymdOf(candidate.interviewDate) },
      deps.secret,
    );
  }

  return { verifyQr, verifyPhotoId, inviteFor };
}

export type VerificationService = ReturnType<typeof createVerificationService<VerifiableCandidate>>;
