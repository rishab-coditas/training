import { ROUND_TYPES, validateRoundSequence, type RoundResult, type RoundType } from '@vr/shared';
import { SYSTEM_ACTOR, type Actor, type Clock } from '../../lib/types';
import { normalisePhone } from '../../lib/phone';
import { localDate } from '../../lib/time';
import type { AuditRecorder } from '../audit/audit.types';
import type { Notifier } from '../notifications/notifications.types';
import {
  EDIT_WINDOW_MINUTES,
  ForbiddenError,
  InvalidStateError,
  type CandidateRow,
  type CurrentRoundView,
  type NewRound,
  type RoundRow,
  type UpcomingView,
} from './interviews.types';
import { AppError, NotFoundError } from '../../lib/errors';

export interface InterviewsRepo {
  findCandidate(id: string): Promise<CandidateRow | null>;
  findForDate(q: { externalId?: string; phone?: string; date: string }): Promise<CandidateRow | null>;
  findByExternalId?(externalId: string): Promise<CandidateRow | null>;
  roundsOf(candidateId: string): Promise<RoundRow[]>;
  findRound(id: string): Promise<RoundRow | null>;
  updateRound(id: string, patch: Partial<RoundRow>): Promise<unknown>;
  updateCandidate(id: string, patch: Partial<CandidateRow>): Promise<unknown>;
  createCandidate(
    c: Omit<CandidateRow, 'id' | 'interviewDate'> & { fullName: string; interviewDate: string },
  ): Promise<CandidateRow>;
  createRounds(candidateId: string, rounds: (NewRound & { roundType: RoundType })[]): Promise<unknown>;
  countWalkInsOn(date: string): Promise<number>;
  findLateScheduled(cutoff: Date): Promise<CandidateRow[]>;
  listForDay?(date: string): Promise<(CandidateRow & { rounds: RoundRow[] })[]>;
}

export interface VisitsPort {
  /** null = the candidate is staying after all (an edited result); restore the normal due time. */
  setExpectedExit(visitId: string, at: Date | null): Promise<unknown>;
}

const DECIDED: RoundResult[] = ['PASS', 'REJECT'];
/** NO_SHOW is included: a late candidate who is at the desk has arrived after all. */
export const CAN_CHECK_IN: string[] = ['SCHEDULED', 'WALK_IN_APPROVED', 'NO_SHOW'];

export function createInterviewsService(deps: {
  repo: InterviewsRepo;
  visits: VisitsPort;
  notifications: Pick<Notifier, 'notify'>;
  audit: AuditRecorder;
  settings: { getAll(): Promise<{ rejectReturnMinutes: number; noShowReleaseMinutes: number; timezone: string }> };
  clock: Clock;
  /** Set at wiring time: lets the waiting visit follow TA's decision. */
  onWalkInDecided?: (visitId: string, approved: boolean, actor: Actor) => Promise<unknown>;
}) {
  const { repo, visits, notifications, audit, clock } = deps;

  const active = (rounds: RoundRow[]) => rounds.filter((r) => r.result !== 'CANCELLED');

  async function mustCandidate(id: string) {
    const c = await repo.findCandidate(id);
    if (!c) throw new NotFoundError('Candidate not found');
    return c;
  }

  async function findScheduledCandidate(q: { externalId?: string; phone?: string; date: Date }) {
    const { timezone } = await deps.settings.getAll();
    const phone = q.phone ? (normalisePhone(q.phone) ?? undefined) : undefined;
    const externalId = q.externalId?.trim() || undefined;
    if (!phone && !externalId) return null;
    const c = await repo.findForDate({ externalId, phone, date: localDate(q.date, timezone) });
    return c && (c.status === 'SCHEDULED' || c.status === 'WALK_IN_APPROVED') ? c : null;
  }

  async function getCurrentRound(candidateId: string, _now?: Date): Promise<CurrentRoundView | null> {
    const rounds = active(await repo.roundsOf(candidateId));
    if (rounds.length === 0) return null;
    // A REJECT ends the interview even if a later round was left PENDING by an edit.
    const rejected = rounds.find((r) => r.result === 'REJECT');
    const r =
      rejected ?? rounds.find((x) => x.result === 'PENDING' || x.result === 'HOLD') ?? rounds[rounds.length - 1]!;
    return {
      type: r.roundType,
      scheduledStart: r.scheduledStart,
      scheduledEnd: r.scheduledEnd,
      result: r.result,
      resultAt: r.resultAt ?? null,
    };
  }

  async function lastRoundEnd(candidateId: string): Promise<Date | null> {
    const rounds = active(await repo.roundsOf(candidateId));
    if (rounds.length === 0) return null;
    return rounds.reduce((a, b) => (a.scheduledEnd > b.scheduledEnd ? a : b)).scheduledEnd;
  }

  async function markCheckedIn(candidateId: string, visitId: string) {
    const c = await mustCandidate(candidateId);
    if (!CAN_CHECK_IN.includes(c.status)) {
      throw new InvalidStateError(`Candidate is ${c.status.toLowerCase()} and can't check in`);
    }
    await repo.updateCandidate(candidateId, { status: 'CHECKED_IN', visitId });
  }

  async function expectCardBack(c: CandidateRow, why: 'REJECTED' | 'COMPLETED') {
    if (!c.visitId) return;
    const { rejectReturnMinutes } = await deps.settings.getAll();
    const at = new Date(clock.now().getTime() + rejectReturnMinutes * 60_000);
    await visits.setExpectedExit(c.visitId, at);
    await notifications.notify({
      type: 'CARD_RETURN_EXPECTED',
      audienceRoles: ['RECEPTION'],
      entityKey: `visit:${c.visitId}`,
      payload: { visitId: c.visitId, candidateRef: c.externalId, reason: why, expectedAt: at.toISOString() },
    });
  }

  async function recordRoundResult(
    input: { roundId: string; result: 'PASS' | 'REJECT' | 'HOLD'; note?: string },
    actor: Actor,
  ) {
    const round = await repo.findRound(input.roundId);
    if (!round) throw new NotFoundError('Round not found');

    const isStaff = actor.role === 'TA' || actor.role === 'ADMIN';
    const ownPanel = actor.role === 'INTERVIEWER' && !!actor.name && actor.name === round.panel;
    if (!isStaff && !ownPanel) throw new ForbiddenError("Forbidden: you are not on this round's panel");

    const now = clock.now();
    const isEdit = DECIDED.includes(round.result);
    if (isEdit) {
      if (!isStaff) throw new ForbiddenError('Forbidden: only TA or an admin can change a recorded result');
      const since = (now.getTime() - (round.resultAt ?? now).getTime()) / 60_000;
      if (since > EDIT_WINDOW_MINUTES) {
        throw new InvalidStateError(`Results can only be changed within ${EDIT_WINDOW_MINUTES} minutes`);
      }
      if (round.result === input.result) return round;
    }
    if (round.result === 'CANCELLED') throw new InvalidStateError('This round was cancelled');

    const candidate = await mustCandidate(round.candidateId);
    const allowedStatus = isEdit ? ['CHECKED_IN', 'REJECTED', 'COMPLETED'] : ['CHECKED_IN'];
    if (!allowedStatus.includes(candidate.status)) {
      throw new InvalidStateError('The candidate has not checked in');
    }

    const rounds = active(await repo.roundsOf(round.candidateId));
    const idx = rounds.findIndex((r) => r.id === round.id);
    if (rounds.slice(0, idx).some((r) => r.result === 'PENDING')) {
      throw new InvalidStateError('Earlier rounds must be decided first');
    }
    const later = (await repo.roundsOf(round.candidateId)).filter((r) => r.scheduledStart > round.scheduledStart);
    const isFinal = rounds.slice(idx + 1).length === 0 || round.roundType === 'HR';

    const previous = round.result;
    await repo.updateRound(round.id, {
      result: input.result,
      resultBy: actor.id,
      resultAt: now,
      note: input.note ?? null,
    });

    if (input.result === 'REJECT') {
      for (const r of later)
        if (r.result === 'PENDING' || r.result === 'HOLD') await repo.updateRound(r.id, { result: 'CANCELLED' });
      await repo.updateCandidate(candidate.id, { status: 'REJECTED' });
      await expectCardBack(candidate, 'REJECTED');
    } else if (input.result === 'PASS' && isFinal) {
      await repo.updateCandidate(candidate.id, { status: 'COMPLETED' });
      await expectCardBack(candidate, 'COMPLETED');
    } else if (isEdit && candidate.status !== 'CHECKED_IN') {
      // An edit took back a REJECT or a final PASS: the candidate is still interviewing.
      if (previous === 'REJECT') {
        for (const r of later) if (r.result === 'CANCELLED') await repo.updateRound(r.id, { result: 'PENDING' });
      }
      await repo.updateCandidate(candidate.id, { status: 'CHECKED_IN' });
      if (candidate.visitId) await visits.setExpectedExit(candidate.visitId, null);
    }

    await audit.record({
      actor,
      action: 'ROUND_RESULT_RECORDED',
      entityType: 'InterviewRound',
      entityId: round.id,
      details: {
        candidateRef: candidate.externalId,
        round: round.roundType,
        result: input.result,
        ...(isEdit ? { editedFrom: previous } : {}),
      },
    });
    return { ...round, result: input.result, resultBy: actor.id, resultAt: now };
  }

  async function requestWalkIn(
    input: { fullName: string; phone: string; email?: string | null; position?: string; visitId: string },
    actor: Actor,
  ) {
    const phone = normalisePhone(input.phone);
    if (!phone) throw new AppError(422, 'VALIDATION', 'Phone number is not valid', ['phone']);
    const { timezone } = await deps.settings.getAll();
    const date = localDate(clock.now(), timezone);
    const n = (await repo.countWalkInsOn(date)) + 1;
    const c = await repo.createCandidate({
      externalId: `WALKIN-${date.replace(/-/g, '')}-${n}`,
      fullName: input.fullName.trim(),
      phone,
      email: input.email ?? null,
      interviewDate: date,
      status: 'WALK_IN_PENDING',
      visitId: input.visitId,
    });
    await notifications.notify({
      type: 'WALK_IN_APPROVAL_NEEDED',
      audienceRoles: ['TA'],
      entityKey: `candidate:${c.id}`,
      payload: {
        candidateId: c.id,
        candidateRef: c.externalId,
        name: c.fullName ?? input.fullName,
        position: input.position ?? null,
      },
    });
    await audit.record({
      actor,
      action: 'WALK_IN_REQUESTED',
      entityType: 'Candidate',
      entityId: c.id,
      details: { candidateRef: c.externalId, visitId: input.visitId, position: input.position ?? null },
    });
    return c;
  }

  const requireTa = (actor: Actor) => {
    if (actor.role !== 'TA' && actor.role !== 'ADMIN')
      throw new ForbiddenError('Forbidden: only TA can decide walk-ins');
  };

  async function approveWalkIn(input: { candidateId: string; rounds: NewRound[] }, actor: Actor) {
    requireTa(actor);
    const c = await mustCandidate(input.candidateId);
    if (c.status !== 'WALK_IN_PENDING') throw new InvalidStateError(`Walk-in is already ${c.status.toLowerCase()}`);
    if (input.rounds.length === 0) throw new AppError(422, 'VALIDATION', 'Add at least one round', ['rounds']);
    if (input.rounds.some((r) => !(ROUND_TYPES as readonly string[]).includes(r.roundType))) {
      throw new AppError(422, 'VALIDATION', `Round must be one of ${ROUND_TYPES.join(', ')}`, ['rounds']);
    }
    const rounds = input.rounds.map((r) => ({ ...r, roundType: r.roundType as RoundType, panel: r.panel ?? null }));
    const problems = validateRoundSequence(rounds);
    if (problems.length) throw new AppError(422, 'VALIDATION', problems.map((p) => p.message).join('; '), ['rounds']);

    await repo.createRounds(c.id, rounds);
    await repo.updateCandidate(c.id, { status: 'WALK_IN_APPROVED' });
    await notifications.notify({
      type: 'WALK_IN_DECIDED',
      audienceRoles: ['RECEPTION'],
      entityKey: `candidate:${c.id}`,
      payload: { candidateId: c.id, visitId: c.visitId, decision: 'APPROVED' },
    });
    await audit.record({
      actor,
      action: 'WALK_IN_APPROVED',
      entityType: 'Candidate',
      entityId: c.id,
      details: { candidateRef: c.externalId, rounds: input.rounds.map((r) => r.roundType) },
    });
    if (c.visitId) await deps.onWalkInDecided?.(c.visitId, true, actor);
  }

  async function rejectWalkIn(input: { candidateId: string; reason: string }, actor: Actor) {
    requireTa(actor);
    const c = await mustCandidate(input.candidateId);
    if (c.status !== 'WALK_IN_PENDING') throw new InvalidStateError(`Walk-in is already ${c.status.toLowerCase()}`);
    await repo.updateCandidate(c.id, { status: 'CANCELLED', visitId: null });
    await notifications.notify({
      type: 'WALK_IN_DECIDED',
      audienceRoles: ['RECEPTION'],
      entityKey: `candidate:${c.id}`,
      payload: { candidateId: c.id, visitId: c.visitId, decision: 'REJECTED', reason: input.reason },
    });
    await audit.record({
      actor,
      action: 'WALK_IN_REJECTED',
      entityType: 'Candidate',
      entityId: c.id,
      details: { candidateRef: c.externalId, reason: input.reason },
    });
    if (c.visitId) await deps.onWalkInDecided?.(c.visitId, false, actor);
  }

  async function markNoShows(now: Date) {
    const { noShowReleaseMinutes } = await deps.settings.getAll();
    const cutoff = new Date(now.getTime() - noShowReleaseMinutes * 60_000);
    const late = (await repo.findLateScheduled(cutoff)).filter((c) => c.status === 'SCHEDULED');
    for (const c of late) {
      await repo.updateCandidate(c.id, { status: 'NO_SHOW' });
      c.status = 'NO_SHOW';
      await audit.record({
        actor: SYSTEM_ACTOR,
        action: 'NO_SHOW_MARKED',
        entityType: 'Candidate',
        entityId: c.id,
        details: { candidateRef: c.externalId },
      });
    }
    return late;
  }

  /** Today's SCHEDULED / WALK_IN_APPROVED / CHECKED_IN candidates for allocation. */
  async function listUpcoming(now: Date): Promise<UpcomingView[]> {
    if (!repo.listForDay) return [];
    const { timezone } = await deps.settings.getAll();
    const list = await repo.listForDay(localDate(now, timezone));
    return list
      .filter((c) => ['SCHEDULED', 'WALK_IN_APPROVED', 'CHECKED_IN'].includes(c.status))
      .map((c) => {
        const first = active(c.rounds).sort((a, b) => a.scheduledStart.getTime() - b.scheduledStart.getTime())[0];
        return first
          ? { candidateId: c.id, firstRoundStart: first.scheduledStart, checkedIn: c.status === 'CHECKED_IN' }
          : null;
      })
      .filter((x): x is UpcomingView => x !== null);
  }

  async function listToday(now: Date) {
    if (!repo.listForDay) return [];
    const { timezone } = await deps.settings.getAll();
    return repo.listForDay(localDate(now, timezone));
  }

  async function cancelCandidate(candidateId: string, actor: Actor) {
    if (actor.role !== 'TA' && actor.role !== 'ADMIN') throw new ForbiddenError('Forbidden: only TA can cancel');
    const c = await mustCandidate(candidateId);
    if (c.status !== 'SCHEDULED')
      throw new InvalidStateError(`Only scheduled candidates can be cancelled (this one is ${c.status.toLowerCase()})`);
    await repo.updateCandidate(c.id, { status: 'CANCELLED' });
    await audit.record({
      actor,
      action: 'CANDIDATE_CANCELLED',
      entityType: 'Candidate',
      entityId: c.id,
      details: { candidateRef: c.externalId },
    });
  }

  async function listForDate(ymd: string) {
    return repo.listForDay ? repo.listForDay(ymd) : [];
  }

  /** The visit ended (checked out or denied): the candidate has no open visit any more. */
  async function clearOpenVisit(candidateId: string) {
    await repo.updateCandidate(candidateId, { visitId: null });
  }

  async function findByExternalId(externalId: string) {
    return repo.findByExternalId ? repo.findByExternalId(externalId) : null;
  }

  return {
    findScheduledCandidate,
    findByExternalId,
    findCandidate: (id: string) => repo.findCandidate(id),
    getCurrentRound,
    lastRoundEnd,
    markCheckedIn,
    recordRoundResult,
    requestWalkIn,
    approveWalkIn,
    rejectWalkIn,
    markNoShows,
    listUpcoming,
    listToday,
    listForDate,
    clearOpenVisit,
    cancelCandidate,
  };
}

export type InterviewsService = ReturnType<typeof createInterviewsService>;
