// Round-sequence rules shared by ta-import, interviews (walk-in approval) and the TA portal form.
import { ROUND_TYPES, type RoundType } from './types';

export interface RoundSlot {
  roundType: RoundType;
  scheduledStart: Date;
  scheduledEnd: Date;
}

export type RoundProblemKind = 'END_BEFORE_START' | 'DUPLICATE' | 'OVERLAP' | 'ORDER';

export interface RoundProblem {
  /** Index into the input array of the round the problem is reported on. */
  index: number;
  kind: RoundProblemKind;
  message: string;
}

const orderOf = (t: RoundType) => ROUND_TYPES.indexOf(t);

/**
 * Checks one candidate's rounds: each ends after it starts, no round type twice,
 * no overlaps, and LVL1 < LVL2 < MANAGERIAL < HR by start time.
 */
export function validateRoundSequence(rounds: RoundSlot[]): RoundProblem[] {
  const problems: RoundProblem[] = [];

  rounds.forEach((r, index) => {
    if (r.scheduledEnd.getTime() <= r.scheduledStart.getTime()) {
      problems.push({ index, kind: 'END_BEFORE_START', message: `${r.roundType} ends before it starts` });
    }
  });

  const seen = new Map<RoundType, number>();
  rounds.forEach((r, index) => {
    if (seen.has(r.roundType)) {
      problems.push({ index, kind: 'DUPLICATE', message: `Duplicate ${r.roundType} round` });
    } else {
      seen.set(r.roundType, index);
    }
  });
  if (problems.length > 0) return problems;

  const sorted = rounds
    .map((r, index) => ({ r, index }))
    .sort((a, b) => a.r.scheduledStart.getTime() - b.r.scheduledStart.getTime());

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const next = sorted[i]!;
    if (next.r.scheduledStart.getTime() < prev.r.scheduledEnd.getTime()) {
      problems.push({
        index: next.index,
        kind: 'OVERLAP',
        message: `${next.r.roundType} overlaps ${prev.r.roundType}`,
      });
    }
    if (orderOf(next.r.roundType) < orderOf(prev.r.roundType)) {
      problems.push({
        index: next.index,
        kind: 'ORDER',
        message: `Rounds out of order: ${prev.r.roundType} is scheduled before ${next.r.roundType}`,
      });
    }
  }
  return problems;
}
