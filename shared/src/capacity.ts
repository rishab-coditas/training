// Planning maths for the card pool, shared by the server allocation engine and the admin
// CapacityPreview so the two can never disagree. Pure functions only.
import type { RoundType } from './types';

export interface CapacityParams {
  /** Probability of passing each round that has a next round. */
  passRates: { LVL1: number; LVL2: number; MANAGERIAL: number };
  /** Hours inside (rounds plus waiting) for a candidate who leaves after each round. */
  timeInsideIfLeavingAfterHours: Record<RoundType, number>;
}

/** Share of candidates who leave after each round (sums to 1). */
export function leaveShares({ passRates: p }: CapacityParams): Record<RoundType, number> {
  return {
    LVL1: 1 - p.LVL1,
    LVL2: p.LVL1 * (1 - p.LVL2),
    MANAGERIAL: p.LVL1 * p.LVL2 * (1 - p.MANAGERIAL),
    HR: p.LVL1 * p.LVL2 * p.MANAGERIAL,
  };
}

/** Expected hours a candidate holds a card. ≈ 2.975 h with the default settings. */
export function expectedStayHours(params: CapacityParams): number {
  const share = leaveShares(params);
  const t = params.timeInsideIfLeavingAfterHours;
  return share.LVL1 * t.LVL1 + share.LVL2 * t.LVL2 + share.MANAGERIAL * t.MANAGERIAL + share.HR * t.HR;
}

/** Probability that a candidate is still inside `hours` after arriving (a step function). */
export function survival(hours: number, params: CapacityParams): number {
  const t = params.timeInsideIfLeavingAfterHours;
  const p = params.passRates;
  if (hours < 0) return 0;
  if (hours < t.LVL1) return 1;
  if (hours < t.LVL2) return p.LVL1;
  if (hours < t.MANAGERIAL) return p.LVL1 * p.LVL2;
  if (hours < t.HR) return p.LVL1 * p.LVL2 * p.MANAGERIAL;
  return 0;
}

/** How many new candidates an hour the candidate share of the pool can absorb. 8 with defaults. */
export function maxCandidateSlotsPerHour(
  totalCards: number,
  params: CapacityParams & { otherVisitorBuffer: number },
): number {
  const stay = expectedStayHours(params);
  if (stay <= 0) return 0;
  return Math.max(0, Math.floor((totalCards - params.otherVisitorBuffer) / stay));
}
