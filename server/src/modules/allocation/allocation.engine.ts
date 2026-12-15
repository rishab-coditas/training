// The card allocation rules. Pure functions: no I/O, no framework, no wall clock.
// See spec/requirements.md (R1–R14) and docs/architecture/ARCHITECTURE.md.
import {
  expectedStayHours as sharedExpectedStayHours,
  maxCandidateSlotsPerHour as sharedMaxSlots,
  survival as sharedSurvival,
} from '@vr/shared';
import type {
  AllocationSettings,
  BookingCheck,
  CardRequest,
  Decision,
  InsideVisitor,
  PoolSnapshot,
  PoolState,
  PriorityTier,
  RequestKind,
  UpcomingCandidate,
  Waiting,
} from './allocation.types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const addMinutes = (d: Date, min: number) => new Date(d.getTime() + min * MINUTE);

export const DEFAULT_ALLOCATION_SETTINGS: AllocationSettings = Object.freeze({
  otherVisitorBuffer: 6,
  minOtherVisitorCards: 3,
  holdBackWindowMinutes: 60,
  showUpRate: 0.85,
  noShowReleaseMinutes: 30,
  rejectReturnMinutes: 15,
  passRates: Object.freeze({ LVL1: 0.4, LVL2: 0.5, MANAGERIAL: 0.7 }),
  timeInsideIfLeavingAfterHours: Object.freeze({ LVL1: 1.75, LVL2: 3.5, MANAGERIAL: 5.25, HR: 6.5 }),
  bookingCapMode: 'WARN',
}) as AllocationSettings;

/** R1: cards to hold back for candidates due soon who haven't arrived. */
export function countReserved(now: Date, upcoming: UpcomingCandidate[], s: AllocationSettings): number {
  const from = addMinutes(now, -s.noShowReleaseMinutes).getTime();
  const to = addMinutes(now, s.holdBackWindowMinutes).getTime();
  const due = upcoming.filter((c) => {
    const t = c.firstRoundStart.getTime();
    return !c.checkedIn && t >= from && t <= to;
  }).length;
  if (due === 0) return 0;
  // Round away float noise (e.g. 10 × 0.85 = 8.500000000000002) before ceil.
  return Math.ceil(Number((due * s.showUpRate).toFixed(9)));
}

/** R2: the live state of the pool. */
export function computePoolState(now: Date, snap: PoolSnapshot, s: AllocationSettings): PoolState {
  const physicallyAvailable = Math.max(0, snap.totalCards - snap.inUse);
  const reservedRaw = countReserved(now, snap.upcoming, s);
  const reserved = Math.min(reservedRaw, Math.max(0, physicallyAvailable - s.minOtherVisitorCards));
  return {
    totalCards: snap.totalCards,
    inUse: snap.inUse,
    physicallyAvailable,
    reservedRaw,
    reserved,
    freeForOthers: physicallyAvailable - reserved,
  };
}

const TIERS: Record<RequestKind, PriorityTier> = {
  SCHEDULED_CANDIDATE: 1,
  WALK_IN_APPROVED: 2,
  VENDOR: 3,
  OTHER: 3,
  WALK_IN_PENDING: 4,
};

/** R3 */
export function priorityTierOf(kind: RequestKind): PriorityTier {
  return TIERS[kind];
}

/** R4: what to do with one card request right now. */
export function decideCardRequest(req: CardRequest, state: PoolState): Decision {
  const priorityTier = priorityTierOf(req.kind);

  if (req.kind === 'SCHEDULED_CANDIDATE' && !req.verified) {
    return { action: 'VERIFY', priorityTier, reason: 'Identity not confirmed: check a photo ID at the desk' };
  }
  if (req.kind === 'WALK_IN_PENDING') {
    return { action: 'AWAIT_APPROVAL', priorityTier, reason: 'Walk-in candidate: waiting for TA to approve' };
  }
  if (priorityTier <= 2) {
    return state.physicallyAvailable > 0
      ? { action: 'ISSUE', priorityTier, reason: 'Candidate: give any available card' }
      : { action: 'WAIT', priorityTier, reason: 'All cards are in use: next returned card goes to this candidate' };
  }
  if (state.freeForOthers > 0) {
    return { action: 'ISSUE', priorityTier, reason: 'A card is free for other visitors' };
  }
  return {
    action: 'WAIT',
    priorityTier,
    reason: state.physicallyAvailable > 0 ? 'Remaining cards are held for candidates due soon' : 'All cards are in use',
  };
}

/** R5: tier first, then arrival. Returns a new array. */
export function rankQueue<T extends Waiting>(waiting: T[]): T[] {
  return [...waiting].sort((a, b) => a.priorityTier - b.priorityTier || a.arrivedAt.getTime() - b.arrivedAt.getTime());
}

/** R6: probability this visitor hands a card back within Δ minutes. */
export function leaveProbabilityWithin(
  now: Date,
  deltaMinutes: number,
  v: InsideVisitor,
  s: AllocationSettings,
): number {
  const horizon = addMinutes(now, deltaMinutes).getTime();

  if (v.visitorType !== 'CANDIDATE') {
    return v.expectedExitAt.getTime() <= horizon ? 1 : 0;
  }

  const r = v.currentRound;
  if (!r) return v.expectedExitAt.getTime() <= horizon ? 1 : 0;

  const leavingAfterResult = r.result === 'REJECT' || (r.type === 'HR' && r.result === 'PASS');
  if (leavingAfterResult) {
    const resultAt = r.resultAt ?? now;
    return addMinutes(resultAt, s.rejectReturnMinutes).getTime() <= horizon ? 1 : 0;
  }
  if (r.result !== 'PENDING') return 0; // HOLD, or PASS on a non-final round
  if (r.scheduledEnd.getTime() > horizon) return 0;
  if (r.type === 'HR') return 1;
  return 1 - s.passRates[r.type];
}

/** R7 */
export function expectedReturns(now: Date, deltaMinutes: number, inside: InsideVisitor[], s: AllocationSettings) {
  return inside.reduce((sum, v) => sum + leaveProbabilityWithin(now, deltaMinutes, v, s), 0);
}

/** R8 */
export function expectedArrivals(
  now: Date,
  deltaMinutes: number,
  upcoming: UpcomingCandidate[],
  s: AllocationSettings,
): number {
  const from = now.getTime();
  const to = addMinutes(now, deltaMinutes).getTime();
  const count = upcoming.filter((c) => {
    const t = c.firstRoundStart.getTime();
    return !c.checkedIn && t > from && t <= to;
  }).length;
  return count * s.showUpRate;
}

/** R9: minutes until a card is likely free for a tier-3 visitor, or null if none expected. */
export function estimateWaitMinutes(
  now: Date,
  snap: PoolSnapshot,
  s: AllocationSettings,
  opts: { stepMinutes?: number; maxMinutes?: number } = {},
): number | null {
  const step = opts.stepMinutes ?? 5;
  const max = opts.maxMinutes ?? 120;
  const state = computePoolState(now, snap, s);
  if (state.freeForOthers > 0) return 0;

  for (let delta = step; delta <= max; delta += step) {
    const expectedFree =
      state.physicallyAvailable +
      expectedReturns(now, delta, snap.inside, s) -
      expectedArrivals(now, delta, snap.upcoming, s);
    if (Math.floor(Number(expectedFree.toFixed(9))) >= 1) return delta;
  }
  return null;
}

/** R10 */
export function expectedStayHours(s: AllocationSettings): number {
  return sharedExpectedStayHours(s);
}

/** R11 */
export function survival(hoursSinceArrival: number, s: AllocationSettings): number {
  return sharedSurvival(hoursSinceArrival, s);
}

/** R12: expected candidate cards in use at `at`, from arrival times. */
export function projectOccupancy(arrivals: Date[], at: Date, s: AllocationSettings): number {
  return arrivals.reduce((sum, a) => {
    if (a.getTime() > at.getTime()) return sum;
    return sum + survival((at.getTime() - a.getTime()) / HOUR, s);
  }, 0);
}

/** R13: would adding one more candidate arrival push expected usage over the candidate budget? */
export function checkBookingCap(args: {
  existingArrivals: Date[];
  proposedArrival: Date;
  totalCards: number;
  settings: AllocationSettings;
}): BookingCheck {
  const { existingArrivals, proposedArrival, totalCards, settings: s } = args;
  const candidateBudget = totalCards - s.otherVisitorBuffer;
  const all = [...existingArrivals, proposedArrival];
  const endMs = proposedArrival.getTime() + s.timeInsideIfLeavingAfterHours.HR * HOUR;

  let peakExpected = -1;
  let peakAt = proposedArrival;
  for (let t = proposedArrival.getTime(); t <= endMs; t += 15 * MINUTE) {
    const at = new Date(t);
    const occ = projectOccupancy(all, at, s);
    if (occ > peakExpected + 1e-9) {
      peakExpected = occ;
      peakAt = at;
    }
  }

  const over = peakExpected > candidateBudget + 1e-9;
  return {
    level: over ? (s.bookingCapMode === 'BLOCK' ? 'BLOCK' : 'WARN') : 'OK',
    peakExpected,
    peakAt,
    candidateBudget,
  };
}

/** R14 */
export function maxCandidateSlotsPerHour(totalCards: number, s: AllocationSettings): number {
  return sharedMaxSlots(totalCards, s);
}
