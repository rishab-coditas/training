'use client';

import { useState } from 'react';
import type { ScheduleCandidate } from '../types';
import { formatTime } from '../format';

type Filter = 'ALL' | 'ARRIVED' | 'NOT_ARRIVED';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ARRIVED', label: 'Arrived' },
  { value: 'NOT_ARRIVED', label: 'Not arrived' },
];

/** Statuses a candidate can only reach after checking in. */
const ARRIVED_STATUSES = new Set(['CHECKED_IN', 'REJECTED', 'COMPLETED']);

const STATUS_LABELS: Record<string, string> = {
  SCHEDULED: 'Scheduled',
  WALK_IN_PENDING: 'Walk-in, awaiting approval',
  WALK_IN_APPROVED: 'Scheduled (walk-in)',
  CHECKED_IN: 'Arrived',
  REJECTED: 'Rejected',
  COMPLETED: 'Completed',
  NO_SHOW: 'No-show',
  CANCELLED: 'Cancelled',
};

const CHIP_CLASSES: Record<string, string> = {
  PENDING: 'bg-slate-100 text-slate-700',
  PASS: 'bg-green-100 text-green-800',
  REJECT: 'bg-red-100 text-red-800',
  HOLD: 'bg-amber-100 text-amber-900',
  CANCELLED: 'bg-slate-50 text-slate-400 line-through',
};

export const hasArrived = (status: string) => ARRIVED_STATUSES.has(status);

export interface TodayScheduleProps {
  candidates: ScheduleCandidate[];
  timeZone?: string;
}

export function TodaySchedule({ candidates, timeZone }: TodayScheduleProps) {
  const [filter, setFilter] = useState<Filter>('ALL');

  const visible = candidates.filter((c) => {
    if (filter === 'ARRIVED') return hasArrived(c.status);
    if (filter === 'NOT_ARRIVED') return !hasArrived(c.status);
    return true;
  });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex gap-2" role="group" aria-label="Filter by arrival">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`rounded-full border px-3 py-1 text-sm ${
              filter === f.value ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <table className="w-full rounded-lg bg-white text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="p-2">Candidate</th>
            <th className="p-2">Rounds</th>
            <th className="p-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 align-top">
              <td className="p-2 font-medium">{c.fullName}</td>
              <td className="p-2">
                <ul className="flex flex-wrap gap-1">
                  {c.rounds.map((r) => (
                    <li
                      key={r.id}
                      data-testid={`chip-${r.id}`}
                      data-result={r.result}
                      title={r.result}
                      className={`rounded px-2 py-0.5 text-xs ${CHIP_CLASSES[r.result] ?? CHIP_CLASSES.PENDING}`}
                    >
                      {r.roundType} {formatTime(r.scheduledStart, timeZone)}
                    </li>
                  ))}
                </ul>
              </td>
              <td className="p-2">{STATUS_LABELS[c.status] ?? c.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {visible.length === 0 && <p className="text-sm text-slate-500">No candidates match this filter.</p>}
    </section>
  );
}
