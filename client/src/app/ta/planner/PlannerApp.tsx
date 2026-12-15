'use client';

import type { BookingCheckBody } from '@vr/shared';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { BookingPlanner } from '@/modules/ta-portal/components/BookingPlanner';
import { TaNav } from '@/modules/ta-portal/components/TaNav';
import { asList, useRemote } from '@/modules/ta-portal/hooks/useRemote';
import { bookedArrivals, hourlyOccupancy } from '@/modules/ta-portal/schedule';
import type { BookingCheckResult, CapacityInfo, OccupancyPoint, ScheduleCandidate } from '@/modules/ta-portal/types';
import type { CapacityParams } from '@vr/shared';

interface PlannerSettings extends CapacityParams {
  officeHours?: { start: string; end: string };
}

const hourOf = (hhmm: string | undefined, fallback: number) => {
  const h = Number(hhmm?.slice(0, 2));
  return Number.isInteger(h) ? h : fallback;
};

export function PlannerApp({ user }: { user: SessionUser }) {
  const capacity = useRemote(async () => ((await api.get('/allocation/pool')) as { capacity: CapacityInfo }).capacity);

  // Chart: today's booked arrivals projected with the shared survival curve, hour by hour across office hours.
  const occupancy = useRemote(async (): Promise<OccupancyPoint[]> => {
    const [settings, today] = await Promise.all([
      api.get('/settings').then((r) => (r as { settings: PlannerSettings }).settings),
      api.get('/interviews/today'),
    ]);
    const arrivals = bookedArrivals(asList<ScheduleCandidate>(today, 'candidates'));
    const from = hourOf(settings.officeHours?.start, 9);
    const to = hourOf(settings.officeHours?.end, 19);
    return hourlyOccupancy(arrivals, settings, new Date(), from, to);
  });

  const check = async (proposedArrival: string) =>
    (await api.post('/allocation/booking-check', { proposedArrival } satisfies BookingCheckBody)) as BookingCheckResult;

  return (
    <AppLayout user={user} title="Visitor Registry · TA">
      <TaNav current="/ta/planner" />
      <div className="flex max-w-4xl flex-col gap-4">
        <h1 className="text-xl font-semibold">Booking planner</h1>
        {capacity.error && (
          <p role="alert" className="text-sm text-red-700">
            {capacity.error}
          </p>
        )}
        {capacity.data ? (
          <BookingPlanner capacity={capacity.data} check={check} occupancy={occupancy.data} />
        ) : (
          !capacity.error && <p className="text-slate-500">Loading…</p>
        )}
        {occupancy.error && (
          <p className="text-sm text-slate-500">Today&apos;s chart is unavailable: {occupancy.error}</p>
        )}
      </div>
    </AppLayout>
  );
}
