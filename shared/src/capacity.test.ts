import { describe, it, expect } from 'vitest';
import { expectedStayHours, leaveShares, maxCandidateSlotsPerHour, survival, validateRoundSequence } from './index';

const P = {
  passRates: { LVL1: 0.4, LVL2: 0.5, MANAGERIAL: 0.7 },
  timeInsideIfLeavingAfterHours: { LVL1: 1.75, LVL2: 3.5, MANAGERIAL: 5.25, HR: 6.5 },
  otherVisitorBuffer: 6,
};

describe('capacity', () => {
  it('leave shares sum to 1', () => {
    const s = leaveShares(P);
    expect(s.LVL1 + s.LVL2 + s.MANAGERIAL + s.HR).toBeCloseTo(1);
  });

  it('expected stay ≈ 2.975 h and 8 slots/hour with defaults', () => {
    expect(expectedStayHours(P)).toBeCloseTo(2.975, 3);
    expect(maxCandidateSlotsPerHour(30, P)).toBe(8);
  });

  it('survival is an exact step function', () => {
    expect(survival(0, P)).toBe(1);
    expect(survival(1.75, P)).toBe(0.4);
    expect(survival(6.5, P)).toBe(0);
    expect(survival(-1, P)).toBe(0);
  });
});

describe('validateRoundSequence', () => {
  const at = (h: string) => new Date(`2026-12-15T${h}:00Z`);
  it('accepts a normal day', () => {
    expect(
      validateRoundSequence([
        { roundType: 'LVL1', scheduledStart: at('10:00'), scheduledEnd: at('11:00') },
        { roundType: 'LVL2', scheduledStart: at('11:00'), scheduledEnd: at('12:00') },
      ]),
    ).toEqual([]);
  });

  it('reports overlap, duplicate, order and end-before-start', () => {
    const kinds = (rs: Parameters<typeof validateRoundSequence>[0]) => validateRoundSequence(rs).map((p) => p.kind);
    expect(
      kinds([
        { roundType: 'LVL1', scheduledStart: at('10:00'), scheduledEnd: at('11:00') },
        { roundType: 'LVL2', scheduledStart: at('10:30'), scheduledEnd: at('11:30') },
      ]),
    ).toEqual(['OVERLAP']);
    expect(
      kinds([
        { roundType: 'LVL1', scheduledStart: at('10:00'), scheduledEnd: at('11:00') },
        { roundType: 'LVL1', scheduledStart: at('12:00'), scheduledEnd: at('13:00') },
      ]),
    ).toEqual(['DUPLICATE']);
    expect(
      kinds([
        { roundType: 'HR', scheduledStart: at('09:00'), scheduledEnd: at('09:30') },
        { roundType: 'LVL1', scheduledStart: at('10:00'), scheduledEnd: at('11:00') },
      ]),
    ).toEqual(['ORDER']);
    expect(kinds([{ roundType: 'LVL1', scheduledStart: at('10:00'), scheduledEnd: at('09:00') }])).toEqual([
      'END_BEFORE_START',
    ]);
  });
});
