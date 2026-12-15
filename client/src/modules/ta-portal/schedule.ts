// Pure helpers over the `GET /api/interviews/today` list, used by the TA pages.
import { survival, type CapacityParams } from '@vr/shared';
import type { OccupancyPoint, PendingWalkIn, ScheduleCandidate, ScheduleRound } from './types';

const live = (r: ScheduleRound) => r.result !== 'CANCELLED';

/** First round still PENDING or on HOLD, skipping CANCELLED ones (same rule as the server's getCurrentRound). */
export function currentRound(c: ScheduleCandidate): ScheduleRound | null {
  return c.rounds.filter(live).find((r) => r.result === 'PENDING' || r.result === 'HOLD') ?? null;
}

export function roundAfter(c: ScheduleCandidate, round: ScheduleRound): ScheduleRound | null {
  const rounds = c.rounds.filter(live);
  const i = rounds.findIndex((r) => r.id === round.id);
  return i >= 0 ? (rounds[i + 1] ?? null) : null;
}

export function pendingWalkIns(candidates: ScheduleCandidate[], now: Date): PendingWalkIn[] {
  return candidates
    .filter((c) => c.status === 'WALK_IN_PENDING')
    .map((c) => ({
      id: c.id,
      fullName: c.fullName,
      phoneLast4: c.phoneLast4 ?? '????',
      waitingMinutes: c.createdAt
        ? Math.max(0, Math.round((now.getTime() - new Date(c.createdAt).getTime()) / 60000))
        : 0,
    }));
}

/** Booked arrival (first live round start) of every candidate still expected or inside today. */
export function bookedArrivals(candidates: ScheduleCandidate[]): Date[] {
  return candidates
    .filter((c) => !['CANCELLED', 'NO_SHOW', 'WALK_IN_PENDING'].includes(c.status))
    .map((c) => c.rounds.filter(live).map((r) => new Date(r.scheduledStart).getTime()))
    .filter((starts) => starts.length > 0)
    .map((starts) => new Date(Math.min(...starts)));
}

/**
 * Expected candidate cards at the start of each hour in [fromHour, toHour] on `day` (browser zone):
 * Σ survival(at − arrival) over arrivals at or before `at`, i.e. the server's projectOccupancy,
 * using the shared `survival` step function.
 */
export function hourlyOccupancy(
  arrivals: Date[],
  params: CapacityParams,
  day: Date,
  fromHour: number,
  toHour: number,
): OccupancyPoint[] {
  const points: OccupancyPoint[] = [];
  for (let h = fromHour; h <= toHour; h++) {
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, 0, 0, 0);
    const expected = arrivals
      .filter((a) => a.getTime() <= at.getTime())
      .reduce((sum, a) => sum + survival((at.getTime() - a.getTime()) / 3_600_000, params), 0);
    points.push({ at: at.toISOString(), expected });
  }
  return points;
}
