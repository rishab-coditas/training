import { Router } from 'express';
import { z } from 'zod';
import { parse, type Guard } from '../../lib/http';
import { localDate } from '../../lib/time';
import type { Clock } from '../../lib/types';
import { checkBookingCap, estimateWaitMinutes, expectedStayHours, maxCandidateSlotsPerHour } from './allocation.engine';
import type { AllocationSettings, PoolSnapshot, PoolState } from './allocation.types';

/** Read-only views of the card pool. All decisions are made inside visitors. */
export function createAllocationRouter(deps: {
  getSnapshot(): Promise<{ now: Date; snapshot: PoolSnapshot; state: PoolState; settings: AllocationSettings }>;
  /** First-round start times of candidates already booked on that local date. */
  bookedArrivals(ymd: string): Promise<Date[]>;
  timezone(): Promise<string>;
  guard: Guard;
  clock: Clock;
}) {
  const r = Router();

  r.get('/pool', deps.guard('RECEPTION', 'TA'), async (_req, res) => {
    const { now, snapshot, state, settings } = await deps.getSnapshot();
    res.json({
      at: now,
      state,
      waitEstimateMinutes: estimateWaitMinutes(now, snapshot, settings),
      capacity: {
        expectedStayHours: expectedStayHours(settings),
        maxCandidateSlotsPerHour: maxCandidateSlotsPerHour(state.totalCards, settings),
        candidateBudget: Math.max(0, state.totalCards - settings.otherVisitorBuffer),
      },
    });
  });

  // TA asks: if I book a candidate at this time, does the pool still hold?
  r.post('/booking-check', deps.guard('TA'), async (req, res) => {
    const { proposedArrival: start } = parse(z.object({ proposedArrival: z.coerce.date() }), req.body);
    const ymd = localDate(start, await deps.timezone());
    const { snapshot, settings } = await deps.getSnapshot();
    const arrivals = await deps.bookedArrivals(ymd);
    res.json(
      checkBookingCap({
        proposedArrival: start,
        existingArrivals: arrivals,
        totalCards: snapshot.totalCards,
        settings,
      }),
    );
  });

  return r;
}
