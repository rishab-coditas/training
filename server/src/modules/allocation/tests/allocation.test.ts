import { describe, it, expect } from 'vitest';
import {
  DEFAULT_ALLOCATION_SETTINGS as S,
  countReserved,
  computePoolState,
  priorityTierOf,
  decideCardRequest,
  rankQueue,
  leaveProbabilityWithin,
  expectedReturns,
  expectedArrivals,
  estimateWaitMinutes,
  expectedStayHours,
  survival,
  projectOccupancy,
  checkBookingCap,
  maxCandidateSlotsPerHour,
} from '../allocation.engine';
import type { InsideVisitor, PoolSnapshot, UpcomingCandidate } from '../allocation.types';

// All times are on one fixed day in UTC, so the tests don't depend on the machine's timezone.
const at = (hhmm: string) => new Date(`2026-12-15T${hhmm}:00Z`);
const NOW = at('10:00');

const due = (hhmm: string, checkedIn = false, id = hhmm): UpcomingCandidate => ({
  candidateId: id,
  firstRoundStart: at(hhmm),
  checkedIn,
});
const many = (n: number, hhmm: string) => Array.from({ length: n }, (_, i) => due(hhmm, false, `${hhmm}-${i}`));

const vendor = (exit: string): InsideVisitor => ({
  visitId: `v-${exit}`,
  visitorType: 'VENDOR',
  checkedInAt: at('09:50'),
  expectedExitAt: at(exit),
});

const candidateIn = (
  type: 'LVL1' | 'LVL2' | 'MANAGERIAL' | 'HR',
  end: string,
  result: 'PENDING' | 'PASS' | 'REJECT' | 'HOLD' = 'PENDING',
  resultAt?: string,
): InsideVisitor => ({
  visitId: `c-${type}-${end}-${result}`,
  visitorType: 'CANDIDATE',
  checkedInAt: at('09:00'),
  expectedExitAt: at('16:00'),
  currentRound: { type, scheduledEnd: at(end), result, resultAt: resultAt ? at(resultAt) : undefined },
});

const snapshot = (p: Partial<PoolSnapshot>): PoolSnapshot => ({
  totalCards: 30,
  inUse: 0,
  upcoming: [],
  inside: [],
  ...p,
});

describe('defaults', () => {
  it('matches the numbers agreed in the planning session', () => {
    expect(S.otherVisitorBuffer).toBe(6);
    expect(S.minOtherVisitorCards).toBe(3);
    expect(S.holdBackWindowMinutes).toBe(60);
    expect(S.showUpRate).toBe(0.85);
    expect(S.noShowReleaseMinutes).toBe(30);
    expect(S.rejectReturnMinutes).toBe(15);
    expect(S.passRates).toEqual({ LVL1: 0.4, LVL2: 0.5, MANAGERIAL: 0.7 });
    expect(S.bookingCapMode).toBe('WARN');
  });
});

describe('R1 countReserved', () => {
  it('is 0 when nobody is due', () => {
    expect(countReserved(NOW, [], S)).toBe(0);
  });

  it('applies the show-up rate and rounds up', () => {
    expect(countReserved(NOW, many(10, '10:30'), S)).toBe(9); // ceil(8.5)
    expect(countReserved(NOW, many(1, '10:30'), S)).toBe(1); // ceil(0.85)
  });

  it('ignores candidates who are already checked in', () => {
    expect(countReserved(NOW, [due('10:30', true), due('10:40')], S)).toBe(1);
  });

  it('includes the edges of the hold-back window', () => {
    expect(countReserved(NOW, [due('11:00')], S)).toBe(1); // now + 60, inclusive
    expect(countReserved(NOW, [due('11:01')], S)).toBe(0); // beyond the window
  });

  it('keeps the hold up to 30 min late and releases it at 31 min (no-show)', () => {
    expect(countReserved(NOW, [due('09:30')], S)).toBe(1);
    expect(countReserved(NOW, [due('09:29')], S)).toBe(0);
  });
});

describe('R2 computePoolState', () => {
  it('30 cards, 24 in use, nobody due → 6 free for others', () => {
    const s = computePoolState(NOW, snapshot({ inUse: 24 }), S);
    expect(s).toMatchObject({ physicallyAvailable: 6, reservedRaw: 0, reserved: 0, freeForOthers: 6 });
  });

  it('holds cards for candidates due soon', () => {
    const s = computePoolState(NOW, snapshot({ inUse: 10, upcoming: many(10, '10:30') }), S);
    expect(s).toMatchObject({ physicallyAvailable: 20, reservedRaw: 9, reserved: 9, freeForOthers: 11 });
  });

  it('never holds back the minimum kept for other visitors', () => {
    const s = computePoolState(NOW, snapshot({ inUse: 20, upcoming: many(20, '10:30') }), S);
    expect(s.reservedRaw).toBe(17);
    expect(s.reserved).toBe(7);
    expect(s.freeForOthers).toBe(3);
  });

  it('gives all remaining cards to others when fewer than the floor are left', () => {
    const s = computePoolState(NOW, snapshot({ inUse: 28, upcoming: many(5, '10:30') }), S);
    expect(s).toMatchObject({ physicallyAvailable: 2, reserved: 0, freeForOthers: 2 });
  });

  it('reports zero when every card is out', () => {
    const s = computePoolState(NOW, snapshot({ inUse: 30 }), S);
    expect(s).toMatchObject({ physicallyAvailable: 0, freeForOthers: 0 });
  });

  it('never goes negative if inUse exceeds totalCards (data drift)', () => {
    expect(computePoolState(NOW, snapshot({ inUse: 31 }), S).physicallyAvailable).toBe(0);
  });
});

describe('R3 priorityTierOf', () => {
  it.each([
    ['SCHEDULED_CANDIDATE', 1],
    ['WALK_IN_APPROVED', 2],
    ['VENDOR', 3],
    ['OTHER', 3],
    ['WALK_IN_PENDING', 4],
  ] as const)('%s → tier %i', (kind, tier) => {
    expect(priorityTierOf(kind)).toBe(tier);
  });
});

describe('R4 decideCardRequest', () => {
  const state = (physicallyAvailable: number, freeForOthers: number) => ({
    totalCards: 30,
    inUse: 30 - physicallyAvailable,
    physicallyAvailable,
    reservedRaw: physicallyAvailable - freeForOthers,
    reserved: physicallyAvailable - freeForOthers,
    freeForOthers,
  });

  it('asks an unverified scheduled candidate to verify first', () => {
    expect(decideCardRequest({ kind: 'SCHEDULED_CANDIDATE', verified: false }, state(5, 5)).action).toBe('VERIFY');
  });

  it('gives a verified candidate a held card even when nothing is free for others', () => {
    const d = decideCardRequest({ kind: 'SCHEDULED_CANDIDATE', verified: true }, state(3, 0));
    expect(d).toMatchObject({ action: 'ISSUE', priorityTier: 1 });
  });

  it('gives an approved walk-in a held card as well', () => {
    expect(decideCardRequest({ kind: 'WALK_IN_APPROVED', verified: true }, state(1, 0)).action).toBe('ISSUE');
  });

  it('makes a candidate wait only when no physical card is left', () => {
    expect(decideCardRequest({ kind: 'SCHEDULED_CANDIDATE', verified: true }, state(0, 0)).action).toBe('WAIT');
  });

  it('issues to a vendor only from cards free for others', () => {
    expect(decideCardRequest({ kind: 'VENDOR', verified: false }, state(4, 1)).action).toBe('ISSUE');
    expect(decideCardRequest({ kind: 'VENDOR', verified: false }, state(4, 0)).action).toBe('WAIT');
  });

  it('never issues to a walk-in awaiting TA approval, even with cards free', () => {
    const d = decideCardRequest({ kind: 'WALK_IN_PENDING', verified: false }, state(10, 10));
    expect(d).toMatchObject({ action: 'AWAIT_APPROVAL', priorityTier: 4 });
  });

  it('always gives a reason', () => {
    expect(decideCardRequest({ kind: 'OTHER', verified: false }, state(0, 0)).reason).toMatch(/\w+/);
  });
});

describe('R5 rankQueue', () => {
  const w = (id: string, tier: 1 | 2 | 3 | 4, hhmm: string) => ({
    visitId: id,
    priorityTier: tier,
    arrivedAt: at(hhmm),
  });

  it('orders by tier, then by arrival', () => {
    const input = [
      w('vendor', 3, '09:00'),
      w('pending', 4, '08:00'),
      w('cand-late', 1, '09:10'),
      w('cand-early', 1, '09:05'),
      w('walkin', 2, '09:01'),
    ];
    expect(rankQueue(input).map((x) => x.visitId)).toEqual(['cand-early', 'cand-late', 'walkin', 'vendor', 'pending']);
  });

  it('ranks an unapproved walk-in below a vendor who arrived later', () => {
    expect(rankQueue([w('pending', 4, '08:00'), w('vendor', 3, '09:00')])[0].visitId).toBe('vendor');
  });

  it('does not change the input array', () => {
    const input = [w('b', 3, '09:00'), w('a', 1, '09:00')];
    rankQueue(input);
    expect(input[0].visitId).toBe('b');
  });
});

describe('R6 leaveProbabilityWithin', () => {
  it('vendor leaving within the window → 1, otherwise 0', () => {
    expect(leaveProbabilityWithin(NOW, 20, vendor('10:15'), S)).toBe(1);
    expect(leaveProbabilityWithin(NOW, 10, vendor('10:15'), S)).toBe(0);
  });

  it('rejected candidate is expected back 15 min after the result', () => {
    const c = candidateIn('LVL1', '10:00', 'REJECT', '09:55');
    expect(leaveProbabilityWithin(NOW, 5, c, S)).toBe(0); // due 10:10
    expect(leaveProbabilityWithin(NOW, 10, c, S)).toBe(1);
  });

  it('pending Lvl1 ending within the window → 1 − pass rate (0.6)', () => {
    expect(leaveProbabilityWithin(NOW, 20, candidateIn('LVL1', '10:10'), S)).toBeCloseTo(0.6);
    expect(leaveProbabilityWithin(NOW, 5, candidateIn('LVL1', '10:10'), S)).toBe(0);
  });

  it("uses each round's own pass rate", () => {
    expect(leaveProbabilityWithin(NOW, 30, candidateIn('LVL2', '10:10'), S)).toBeCloseTo(0.5);
    expect(leaveProbabilityWithin(NOW, 30, candidateIn('MANAGERIAL', '10:10'), S)).toBeCloseTo(0.3);
  });

  it('HR is the last round: a candidate whose HR round ends in the window leaves for sure', () => {
    expect(leaveProbabilityWithin(NOW, 30, candidateIn('HR', '10:20'), S)).toBe(1);
    expect(leaveProbabilityWithin(NOW, 30, candidateIn('HR', '09:40', 'PASS', '09:50'), S)).toBe(1);
  });

  it('HOLD or a non-final PASS → 0', () => {
    expect(leaveProbabilityWithin(NOW, 60, candidateIn('LVL1', '10:10', 'HOLD', '10:00'), S)).toBe(0);
    expect(leaveProbabilityWithin(NOW, 60, candidateIn('LVL1', '10:10', 'PASS', '10:00'), S)).toBe(0);
  });

  it('candidate with no current round falls back to expectedExitAt', () => {
    const c: InsideVisitor = { ...candidateIn('LVL1', '10:10'), currentRound: undefined, expectedExitAt: at('10:15') };
    expect(leaveProbabilityWithin(NOW, 20, c, S)).toBe(1);
    expect(leaveProbabilityWithin(NOW, 10, c, S)).toBe(0);
  });

  it('REJECT without a resultAt counts the return window from now', () => {
    const c = candidateIn('LVL1', '10:00', 'REJECT');
    expect(leaveProbabilityWithin(NOW, 14, c, S)).toBe(0);
    expect(leaveProbabilityWithin(NOW, 15, c, S)).toBe(1);
  });
});

describe('R7/R8 expectedReturns and expectedArrivals', () => {
  it('sums leave probabilities', () => {
    const inside = [vendor('10:10'), candidateIn('LVL1', '10:10'), candidateIn('LVL2', '10:10')];
    expect(expectedReturns(NOW, 15, inside, S)).toBeCloseTo(1 + 0.6 + 0.5);
  });

  it('counts not-checked-in arrivals strictly after now, times the show-up rate', () => {
    const up = [due('10:00'), due('10:10'), due('10:20'), due('10:15', true), due('11:30')];
    expect(expectedArrivals(NOW, 30, up, S)).toBeCloseTo(2 * 0.85);
  });
});

describe('R9 estimateWaitMinutes', () => {
  it('is 0 when a card is free for others', () => {
    expect(estimateWaitMinutes(NOW, snapshot({ inUse: 20 }), S)).toBe(0);
  });

  it('uses the next vendor exit when the pool is full', () => {
    const snap = snapshot({ inUse: 30, inside: [vendor('10:12')] });
    expect(estimateWaitMinutes(NOW, snap, S)).toBe(15);
  });

  it('needs at least one whole expected card: two Lvl1 rounds ending → 1.2 cards', () => {
    const snap = snapshot({ inUse: 30, inside: [candidateIn('LVL1', '10:08'), candidateIn('LVL1', '10:09')] });
    expect(estimateWaitMinutes(NOW, snap, S)).toBe(10);
  });

  it('returns null when nothing is expected within the horizon', () => {
    const snap = snapshot({ inUse: 30, inside: [candidateIn('LVL1', '10:08')] }); // only 0.6
    expect(estimateWaitMinutes(NOW, snap, S)).toBeNull();
  });

  it('subtracts candidates expected to arrive', () => {
    const snap = snapshot({ inUse: 30, inside: [vendor('10:04')], upcoming: [due('10:03'), due('10:04')] });
    // at Δ=5: 0 + 1 − 1.7 → still none free
    expect(estimateWaitMinutes(NOW, snap, S)).toBeNull();
  });
});

describe('R10–R14 planning maths', () => {
  it('expected stay with default pass rates ≈ 2.975 h', () => {
    expect(expectedStayHours(S)).toBeCloseTo(2.975, 3);
  });

  it('expected stay is 6.5 h when everyone passes', () => {
    expect(expectedStayHours({ ...S, passRates: { LVL1: 1, LVL2: 1, MANAGERIAL: 1 } })).toBeCloseTo(6.5);
  });

  it('survival steps down after each round (R11)', () => {
    expect(survival(0, S)).toBe(1);
    expect(survival(1.74, S)).toBe(1);
    expect(survival(1.75, S)).toBeCloseTo(0.4);
    expect(survival(4, S)).toBeCloseTo(0.2);
    expect(survival(6, S)).toBeCloseTo(0.14);
    expect(survival(6.5, S)).toBe(0);
  });

  it('projects expected occupancy from arrival times (R12)', () => {
    const arrivals = Array.from({ length: 8 }, () => at('10:00'));
    expect(projectOccupancy(arrivals, at('10:30'), S)).toBeCloseTo(8);
    expect(projectOccupancy(arrivals, at('12:00'), S)).toBeCloseTo(3.2);
    expect(projectOccupancy(arrivals, at('09:00'), S)).toBe(0); // not arrived yet
  });

  it('booking cap OK up to the 24-card candidate budget (R13)', () => {
    const r = checkBookingCap({
      existingArrivals: Array.from({ length: 23 }, () => at('10:00')),
      proposedArrival: at('10:00'),
      totalCards: 30,
      settings: S,
    });
    expect(r).toMatchObject({ level: 'OK', candidateBudget: 24 });
    expect(r.peakExpected).toBeCloseTo(24);
  });

  it('booking cap warns over budget, and blocks in BLOCK mode (R13)', () => {
    const args = {
      existingArrivals: Array.from({ length: 24 }, () => at('10:00')),
      proposedArrival: at('10:00'),
      totalCards: 30,
    };
    expect(checkBookingCap({ ...args, settings: S }).level).toBe('WARN');
    expect(checkBookingCap({ ...args, settings: { ...S, bookingCapMode: 'BLOCK' } }).level).toBe('BLOCK');
  });

  it('booking cap counts earlier arrivals still likely inside (R13)', () => {
    // 30 who arrived at 08:00 contribute 0.4 each at 10:00 = 12. Adding 13 more at 10:00 → 25 > 24.
    const r = checkBookingCap({
      existingArrivals: [
        ...Array.from({ length: 30 }, () => at('08:00')),
        ...Array.from({ length: 12 }, () => at('10:00')),
      ],
      proposedArrival: at('10:00'),
      totalCards: 30,
      settings: S,
    });
    expect(r.level).toBe('WARN');
    expect(r.peakAt.getTime()).toBeGreaterThanOrEqual(at('10:00').getTime());
  });

  it('max new candidates per hour = 8 with defaults', () => {
    expect(maxCandidateSlotsPerHour(30, S)).toBe(8);
  });
});

describe('non-functional: each call under 5 ms for 200 inside and 200 upcoming', () => {
  // Median of several runs against the spec's budget, so a slow CI tick doesn't flake the test.
  const medianMs = (fn: () => unknown, runs = 25) => {
    fn(); // warm up
    const times = Array.from({ length: runs }, () => {
      const t = performance.now();
      fn();
      return performance.now() - t;
    }).sort((a, b) => a - b);
    return times[Math.floor(runs / 2)];
  };

  const upcoming = Array.from({ length: 200 }, (_, i) => due(i % 2 ? '10:30' : '11:30', false, `u${i}`));
  const inside: InsideVisitor[] = Array.from({ length: 200 }, (_, i) =>
    i % 2 ? vendor('13:00') : candidateIn('LVL2', '13:00'),
  );
  // No card free for others, so estimateWaitMinutes walks the whole horizon (its worst case).
  const full = snapshot({ inUse: 30, upcoming, inside });

  it.each([
    ['computePoolState', () => computePoolState(NOW, full, S)],
    ['estimateWaitMinutes', () => estimateWaitMinutes(NOW, full, S)],
    ['expectedReturns', () => expectedReturns(NOW, 60, inside, S)],
    [
      'checkBookingCap',
      () =>
        checkBookingCap({
          existingArrivals: upcoming.map((u) => u.firstRoundStart),
          proposedArrival: at('11:00'),
          totalCards: 30,
          settings: S,
        }),
    ],
  ])('%s', (_name, fn) => {
    expect(medianMs(fn)).toBeLessThan(5);
  });
});
