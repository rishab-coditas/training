import { VISITOR_TYPES, type PriorityTier, type RequestKind, type RoundType } from '@vr/shared';
import { AppError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { normalisePhone } from '../../lib/phone';
import { inTx, type Actor, type Clock, type TxLike } from '../../lib/types';
import type { AuditRecorder } from '../audit/audit.types';
import type { Notifier } from '../notifications/notifications.types';
import {
  computePoolState,
  decideCardRequest,
  estimateWaitMinutes,
  expectedReturns,
  rankQueue,
} from '../allocation/allocation.engine';
import type {
  AllocationSettings,
  CurrentRound,
  Decision,
  InsideVisitor,
  PoolSnapshot,
  PoolState,
  UpcomingCandidate,
} from '../allocation/allocation.types';
import { classifyVisitor } from './visitors.classifier';
import {
  BackfillConflictError,
  DuplicateVisitError,
  NotAllowedNowError,
  VisitStateError,
  type BackfillEntry,
  type CheckInInput,
  type CheckInResult,
  type VisitRow,
} from './visitors.types';

type NewVisit = Omit<VisitRow, 'id' | 'checkedInAt' | 'checkedOutAt' | 'expectedExitAt'>;

export interface VisitsRepo {
  create(v: NewVisit, tx?: unknown): Promise<VisitRow>;
  findById(id: string): Promise<VisitRow | null>;
  update(id: string, patch: Partial<VisitRow>, tx?: unknown): Promise<unknown>;
  findOpenForCandidateToday(candidateId: string): Promise<VisitRow | null>;
  listWaiting(): Promise<VisitRow[]>;
  listInside(): Promise<VisitRow[]>;
  findCardConflicts(entries: BackfillEntry[]): Promise<{ row: number; cardCode: string }[]>;
  createBackfilled(entries: BackfillEntry[], createdBy: string | null, tx?: unknown): Promise<unknown>;
}

interface CandidateRef {
  id: string;
  status: string;
  fullName?: string;
}

interface CurrentRoundView {
  type: RoundType;
  scheduledEnd: Date;
  result: string;
  resultAt?: Date | null;
}

export interface VisitorsDeps {
  visitsRepo: VisitsRepo;
  interviews: {
    findScheduledCandidate(q: { externalId?: string; phone?: string; date: Date }): Promise<CandidateRef | null>;
    requestWalkIn(
      input: { fullName: string; phone: string; email?: string | null; position?: string; visitId: string },
      actor: Actor,
    ): Promise<CandidateRef>;
    listUpcoming(now: Date): Promise<UpcomingCandidate[]>;
    lastRoundEnd(candidateId: string): Promise<Date | null>;
    markCheckedIn(candidateId: string, visitId: string): Promise<unknown>;
    getCurrentRound?(candidateId: string, now: Date): Promise<CurrentRoundView | null>;
    findCandidate?(candidateId: string): Promise<CandidateRef | null>;
    clearOpenVisit?(candidateId: string): Promise<unknown>;
  };
  verification: {
    verifyQr(token: string, actor: Actor): Promise<{ ok: boolean; candidate?: unknown; reason?: string }>;
    verifyPhotoId(input: { candidateId: string; idType: never; idLast4: string }, actor: Actor): Promise<unknown>;
  };
  cards: {
    countInUse(): Promise<number>;
    countActive(): Promise<number>;
    issueCard(input: { cardCode: string; visitId: string; dueBackAt: Date }, actor: Actor): Promise<unknown>;
    returnCard(input: { cardCode: string }, actor: Actor): Promise<{ visitId: string; overdueMinutes: number }>;
    setDueBack(visitId: string, at: Date): Promise<void>;
  };
  notifications: Pick<Notifier, 'notify' | 'publishLive'>;
  audit: AuditRecorder;
  settings: {
    getAll(): Promise<
      Omit<AllocationSettings, 'bookingCapMode'> & {
        bookingCapMode?: string;
        maxStayMinutes: { CANDIDATE: number; VENDOR: number; OTHER: number };
      }
    >;
  };
  tx: TxLike;
  clock: Clock;
}

/** Grace after the last round before a candidate's card counts as overdue. */
const AFTER_LAST_ROUND_MINUTES = 30;
/** Mirrors interviews' CAN_CHECK_IN (NO_SHOW: arrived late but is at the desk). */
const CANDIDATE_CAN_CHECK_IN = ['SCHEDULED', 'WALK_IN_APPROVED', 'NO_SHOW'];
const ENGINE_RESULTS = new Set(['PENDING', 'PASS', 'REJECT', 'HOLD']);
const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const QUEUE_ROLES = ['RECEPTION', 'ADMIN'] as const;

type VisitorSettings = AllocationSettings & { maxStayMinutes: { CANDIDATE: number; VENDOR: number; OTHER: number } };

export function createVisitorsService(deps: VisitorsDeps) {
  const { visitsRepo, interviews, verification, cards, notifications, audit, clock } = deps;
  const loadSettings = async () => (await deps.settings.getAll()) as VisitorSettings;
  /** rankQueue works on {visitId, priorityTier, arrivedAt}. */
  const rank = (rows: VisitRow[]) => rankQueue(rows.map((v) => ({ ...v, visitId: v.id })));
  const runTx = <T>(fn: (tx: unknown) => Promise<T>) => inTx(deps.tx, fn);
  const queueChanged = () =>
    notifications.publishLive({ type: 'QUEUE_CHANGED', data: { at: clock.now() } }, [...QUEUE_ROLES]);

  async function mustVisit(id: string) {
    const v = await visitsRepo.findById(id);
    if (!v) throw new NotFoundError('Visit not found');
    return v;
  }

  // ---- pool snapshot -------------------------------------------------------

  async function insideVisitors(now: Date): Promise<(VisitRow & { currentRound?: CurrentRound })[]> {
    const rows = await visitsRepo.listInside();
    return Promise.all(
      rows.map(async (v) => {
        if (!v.candidateId || !interviews.getCurrentRound) return v;
        const r = await interviews.getCurrentRound(v.candidateId, now);
        if (!r || !ENGINE_RESULTS.has(r.result)) return v;
        return {
          ...v,
          currentRound: {
            type: r.type,
            scheduledEnd: r.scheduledEnd,
            result: r.result as CurrentRound['result'],
            ...(r.resultAt ? { resultAt: r.resultAt } : {}),
          },
        };
      }),
    );
  }

  async function buildPoolSnapshot(now: Date): Promise<PoolSnapshot> {
    const [totalCards, inUse, upcoming, inside] = await Promise.all([
      cards.countActive(),
      cards.countInUse(),
      interviews.listUpcoming(now),
      insideVisitors(now),
    ]);
    const engineInside: InsideVisitor[] = inside.map((v) => ({
      visitId: v.id,
      visitorType: v.visitorType,
      checkedInAt: v.checkedInAt ?? v.arrivedAt,
      expectedExitAt: v.expectedExitAt ?? addMinutes(v.checkedInAt ?? v.arrivedAt, 60),
      ...(v.currentRound ? { currentRound: v.currentRound } : {}),
    }));
    return { totalCards, inUse, upcoming, inside: engineInside };
  }

  async function getSnapshot() {
    const now = clock.now();
    const settings = await loadSettings();
    const snapshot = await buildPoolSnapshot(now);
    return { now, snapshot, state: computePoolState(now, snapshot, settings), settings };
  }

  // ---- decisions -----------------------------------------------------------

  function kindOfVisit(v: VisitRow): RequestKind {
    switch (v.priorityTier) {
      case 1:
        return 'SCHEDULED_CANDIDATE';
      case 2:
        return 'WALK_IN_APPROVED';
      case 4:
        return 'WALK_IN_PENDING';
      default:
        return v.visitorType === 'VENDOR' ? 'VENDOR' : 'OTHER';
    }
  }

  const decideFor = (kind: RequestKind, verified: boolean, state: PoolState): Decision =>
    decideCardRequest({ kind, verified }, state);

  /** Minutes until a card is likely free for this tier, or null if not within 2 h. */
  function waitFor(tier: PriorityTier, decision: Decision, now: Date, snap: PoolSnapshot, s: AllocationSettings) {
    if (decision.action === 'ISSUE') return 0;
    if (decision.action !== 'WAIT') return null;
    if (tier >= 3) return estimateWaitMinutes(now, snap, s);
    // Candidates may use any physical card, so only returns matter.
    const free = Math.max(0, snap.totalCards - snap.inUse);
    for (let delta = 5; delta <= 120; delta += 5) {
      if (Math.floor(Number((free + expectedReturns(now, delta, snap.inside, s)).toFixed(9))) >= 1) return delta;
    }
    return null;
  }

  async function poolLowCheck(state: PoolState, tier: PriorityTier, decision: Decision) {
    if (state.freeForOthers === 0 && tier === 3 && decision.action === 'WAIT') {
      await notifications.notify({
        type: 'CARD_POOL_LOW',
        audienceRoles: ['RECEPTION', 'ADMIN'],
        entityKey: 'pool',
        payload: { inUse: state.inUse, totalCards: state.totalCards, reserved: state.reserved },
      });
    }
  }

  async function queuePositionOf(visitId: string) {
    const ranked = rank(await visitsRepo.listWaiting());
    const i = ranked.findIndex((v) => v.id === visitId);
    return i < 0 ? null : i + 1;
  }

  // ---- check-in ------------------------------------------------------------

  async function checkIn(input: CheckInInput, actor: Actor): Promise<CheckInResult> {
    const now = clock.now();
    const phone = input.phone ? normalisePhone(input.phone) : null;
    if (input.phone && !phone) throw new AppError(422, 'VALIDATION', 'Phone number is not valid', ['phone']);

    let verifiedCandidate: CandidateRef | null = null;
    if (input.qrToken) {
      const qr = await verification.verifyQr(input.qrToken, actor);
      if (qr.ok && qr.candidate) verifiedCandidate = qr.candidate as CandidateRef;
    }
    const lookup = !verifiedCandidate && phone ? await interviews.findScheduledCandidate({ phone, date: now }) : null;
    const cls = classifyVisitor({ declaredPurpose: input.declaredPurpose, verifiedCandidate }, lookup);
    // A candidate on the sheet is recorded under the sheet's name; everyone else must give one.
    const fullName = (verifiedCandidate ?? lookup)?.fullName?.trim() || input.fullName?.trim() || '';
    if (!fullName) throw new AppError(422, 'VALIDATION', 'Name is required', ['fullName']);

    if (cls.candidateId && (await visitsRepo.findOpenForCandidateToday(cls.candidateId))) {
      throw new DuplicateVisitError();
    }
    if (cls.kind === 'WALK_IN_PENDING' && !phone) {
      throw new AppError(422, 'VALIDATION', 'A phone number is needed for a walk-in candidate', ['phone']);
    }

    const settings = await loadSettings();
    const snapshot = await buildPoolSnapshot(now);
    const state = computePoolState(now, snapshot, settings);
    const verified = !!verifiedCandidate;
    const decision = decideFor(cls.kind, verified, state);

    // Not one transaction: interviews writes through its own client and must see the visit.
    // If the walk-in request fails, the visit is closed so nobody waits on it.
    const visit = await (async () => {
      const v = await visitsRepo.create({
        visitorType: cls.visitorType,
        candidateId: cls.candidateId ?? null,
        fullName,
        phone,
        company: input.company?.trim() || null,
        purpose: input.purpose?.trim() || (input.declaredPurpose === 'INTERVIEW' ? 'Interview' : null),
        hostName: input.hostName?.trim() || null,
        channel: input.channel,
        priorityTier: decision.priorityTier,
        verificationMethod: verified ? 'QR' : 'NONE',
        status: 'WAITING',
        arrivedAt: now,
        createdBy: actor.id,
      });
      if (cls.kind === 'WALK_IN_PENDING') {
        try {
          const c = await interviews.requestWalkIn(
            { fullName, phone: phone!, email: input.email ?? null, position: input.position, visitId: v.id },
            actor,
          );
          await visitsRepo.update(v.id, { candidateId: c.id });
          v.candidateId = c.id;
        } catch (e) {
          await visitsRepo.update(v.id, { status: 'DENIED' }).catch(() => undefined);
          throw e;
        }
      }
      return v;
    })();

    await poolLowCheck(state, decision.priorityTier, decision);
    queueChanged();
    return {
      visit,
      decision,
      queuePosition: await queuePositionOf(visit.id),
      waitEstimateMinutes: waitFor(decision.priorityTier, decision, now, snapshot, settings),
    };
  }

  /** Called when TA decides a walk-in: approved → tier 2; rejected → the visit is denied. */
  async function walkInDecided(visitId: string, approved: boolean, actor: Actor) {
    const v = await visitsRepo.findById(visitId);
    if (!v || v.status !== 'WAITING') return;
    if (approved) await visitsRepo.update(v.id, { priorityTier: 2 });
    else {
      await visitsRepo.update(v.id, { status: 'DENIED' });
      await audit.record({
        actor,
        action: 'VISIT_DENIED',
        entityType: 'Visit',
        entityId: v.id,
        details: { reason: 'Walk-in not approved' },
      });
    }
    queueChanged();
  }

  // ---- issue / return ------------------------------------------------------

  async function dueBackFor(v: VisitRow, from: Date, maxStay: { CANDIDATE: number; VENDOR: number; OTHER: number }) {
    let due = addMinutes(from, maxStay[v.visitorType]);
    if (v.candidateId) {
      const last = await interviews.lastRoundEnd(v.candidateId);
      if (last) {
        const afterLast = addMinutes(last, AFTER_LAST_ROUND_MINUTES);
        if (afterLast > due) due = afterLast;
      }
    }
    return due;
  }

  async function issueCardForVisit(
    input: { visitId: string; cardCode: string; override?: boolean; reason?: string },
    actor: Actor,
  ) {
    const now = clock.now();
    const visit = await mustVisit(input.visitId);
    if (visit.status !== 'WAITING') throw new VisitStateError(`Visit is ${visit.status.toLowerCase()}`);

    const settings = await loadSettings();
    const snapshot = await buildPoolSnapshot(now);
    const state = computePoolState(now, snapshot, settings);
    const decision = decideFor(kindOfVisit(visit), visit.verificationMethod !== 'NONE', state);

    const overriding = decision.action !== 'ISSUE';
    if (overriding) {
      // Holds can be overridden; identity checks and TA approval cannot.
      if (!input.override || decision.action !== 'WAIT') throw new NotAllowedNowError(decision.reason);
      if (!input.reason?.trim()) throw new AppError(422, 'VALIDATION', 'Give a reason for the override', ['reason']);
    }

    // Check the candidate before the card moves, so a refusal leaves nothing half done.
    if (visit.candidateId && interviews.findCandidate) {
      const c = await interviews.findCandidate(visit.candidateId);
      if (!c || !CANDIDATE_CAN_CHECK_IN.includes(c.status)) {
        throw new VisitStateError(
          `Candidate is ${c ? c.status.toLowerCase().replace(/_/g, ' ') : 'missing'} and can't check in`,
        );
      }
    }
    const dueBackAt = await dueBackFor(visit, now, settings.maxStayMinutes);
    await cards.issueCard({ cardCode: input.cardCode, visitId: visit.id, dueBackAt }, actor);
    await visitsRepo.update(visit.id, { status: 'CHECKED_IN', checkedInAt: now, expectedExitAt: dueBackAt });
    if (visit.candidateId) await interviews.markCheckedIn(visit.candidateId, visit.id);

    await audit.record({
      actor,
      action: 'VISIT_CHECKED_IN',
      entityType: 'Visit',
      entityId: visit.id,
      details: {
        cardCode: input.cardCode.trim().toUpperCase(),
        visitorType: visit.visitorType,
        priorityTier: visit.priorityTier,
        dueBackAt: dueBackAt.toISOString(),
        ...(overriding ? { override: true, reason: input.reason!.trim(), decision: decision.action } : {}),
      },
    });
    queueChanged();
    return { visitId: visit.id, dueBackAt };
  }

  async function checkOut(input: { cardCode: string }, actor: Actor) {
    const now = clock.now();
    const returned = await cards.returnCard({ cardCode: input.cardCode }, actor);
    const visit = await mustVisit(returned.visitId);

    let leftWithoutResult = false;
    if (visit.candidateId && interviews.findCandidate) {
      const c = await interviews.findCandidate(visit.candidateId);
      leftWithoutResult = c?.status === 'CHECKED_IN';
    }
    await visitsRepo.update(visit.id, { status: 'CHECKED_OUT', checkedOutAt: now, leftWithoutResult });
    if (visit.candidateId && interviews.clearOpenVisit) await interviews.clearOpenVisit(visit.candidateId);

    await audit.record({
      actor,
      action: 'VISIT_CHECKED_OUT',
      entityType: 'Visit',
      entityId: visit.id,
      details: {
        cardCode: input.cardCode.trim().toUpperCase(),
        overdueMinutes: returned.overdueMinutes,
        leftWithoutResult,
      },
    });
    queueChanged();
    return { visitId: visit.id, overdueMinutes: returned.overdueMinutes, leftWithoutResult };
  }

  // ---- photo ID, queue, inside, deny --------------------------------------

  async function markPhotoIdVerified(visitId: string, input: { idType: string; idLast4: string }, actor: Actor) {
    const visit = await mustVisit(visitId);
    if (visit.status !== 'WAITING') throw new VisitStateError(`Visit is ${visit.status.toLowerCase()}`);
    if (!visit.candidateId) throw new VisitStateError('Only candidates need an ID check');
    await verification.verifyPhotoId(
      { candidateId: visit.candidateId, idType: input.idType as never, idLast4: input.idLast4 },
      actor,
    );
    await visitsRepo.update(visit.id, { verificationMethod: 'PHOTO_ID' });
    visit.verificationMethod = 'PHOTO_ID';

    const now = clock.now();
    const settings = await loadSettings();
    const snapshot = await buildPoolSnapshot(now);
    const decision = decideFor(kindOfVisit(visit), true, computePoolState(now, snapshot, settings));
    queueChanged();
    return { visit, decision, waitEstimateMinutes: waitFor(visit.priorityTier, decision, now, snapshot, settings) };
  }

  async function listQueue() {
    const now = clock.now();
    const settings = await loadSettings();
    const [waiting, snapshot] = await Promise.all([visitsRepo.listWaiting(), buildPoolSnapshot(now)]);
    const state = computePoolState(now, snapshot, settings);
    return rank(waiting).map((v, i) => {
      const decision = decideFor(kindOfVisit(v), v.verificationMethod !== 'NONE', state);
      const { phone, visitId: _visitId, ...rest } = v;
      return {
        ...rest,
        phoneLast4: phone ? phone.slice(-4) : null,
        queuePosition: i + 1,
        decision,
        waitEstimateMinutes: waitFor(v.priorityTier, decision, now, snapshot, settings),
      };
    });
  }

  async function listInside() {
    const now = clock.now();
    return (await insideVisitors(now)).map(({ phone, ...v }) => ({
      ...v,
      phoneLast4: phone ? phone.slice(-4) : null,
      overdue: !!v.expectedExitAt && v.expectedExitAt < now,
    }));
  }

  async function deny(visitId: string, reason: string, actor: Actor) {
    const visit = await mustVisit(visitId);
    if (visit.status !== 'WAITING') throw new VisitStateError(`Visit is ${visit.status.toLowerCase()}`);
    await visitsRepo.update(visit.id, { status: 'DENIED' });
    if (visit.candidateId && interviews.clearOpenVisit) await interviews.clearOpenVisit(visit.candidateId);
    await audit.record({ actor, action: 'VISIT_DENIED', entityType: 'Visit', entityId: visit.id, details: { reason } });
    queueChanged();
  }

  // ---- expected exit -------------------------------------------------------

  async function setExpectedExit(visitId: string, at: Date | null) {
    const visit = await mustVisit(visitId);
    let when = at;
    if (when === null) {
      // An edited result means the candidate is staying: restore the normal due time.
      const { maxStayMinutes } = await loadSettings();
      when = await dueBackFor(visit, visit.checkedInAt ?? visit.arrivedAt, maxStayMinutes);
    }
    await visitsRepo.update(visit.id, { expectedExitAt: when });
    if (visit.status === 'CHECKED_IN') await cards.setDueBack(visit.id, when);
    notifications.publishLive({ type: 'POOL_STATE_CHANGED', data: { at: clock.now() } }, [...QUEUE_ROLES]);
  }

  // ---- backfill ------------------------------------------------------------

  async function backfill(entries: (Omit<BackfillEntry, 'visitorType'> & { visitorType: string })[], actor: Actor) {
    if (actor.role !== 'RECEPTION' && actor.role !== 'ADMIN') {
      throw new ForbiddenError('Forbidden: only reception can enter the paper register');
    }
    if (entries.length === 0) throw new AppError(422, 'VALIDATION', 'Add at least one entry', ['entries']);
    const now = clock.now();
    const bad = entries.flatMap((e, i) => {
      const problems: string[] = [];
      if (e.checkedInAt > now) problems.push(`entries.${i}.checkedInAt`);
      if (e.checkedOutAt && (e.checkedOutAt <= e.checkedInAt || e.checkedOutAt > now))
        problems.push(`entries.${i}.checkedOutAt`);
      return problems;
    });
    entries.forEach((e, i) => {
      if (!(VISITOR_TYPES as readonly string[]).includes(e.visitorType)) bad.push(`entries.${i}.visitorType`);
    });
    if (bad.length) throw new AppError(422, 'VALIDATION', 'Check the highlighted entries', bad);

    const normalised: BackfillEntry[] = entries.map((e) => ({
      ...e,
      visitorType: e.visitorType as BackfillEntry['visitorType'],
      cardCode: e.cardCode.trim().toUpperCase(),
      phone: e.phone ? normalisePhone(e.phone) : null,
    }));
    const conflicts = await visitsRepo.findCardConflicts(normalised);
    if (conflicts.length) throw new BackfillConflictError(conflicts);

    await runTx((tx) => visitsRepo.createBackfilled(normalised, actor.id, tx));
    await audit.record({
      actor,
      action: 'VISIT_BACKFILLED',
      entityType: 'Visit',
      entityId: null,
      details: {
        count: normalised.length,
        stillInside: normalised.filter((e) => !e.checkedOutAt).length,
        cards: normalised.map((e) => e.cardCode),
      },
    });
    queueChanged();
    return { created: normalised.length };
  }

  return {
    checkIn,
    walkInDecided,
    issueCardForVisit,
    checkOut,
    markPhotoIdVerified,
    listQueue,
    listInside,
    deny,
    setExpectedExit,
    findById: (id: string) => visitsRepo.findById(id),
    backfill,
    buildPoolSnapshot,
    getSnapshot,
  };
}

export type VisitorsService = ReturnType<typeof createVisitorsService>;
