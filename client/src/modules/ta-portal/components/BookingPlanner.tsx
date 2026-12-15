'use client';

import { useId, useState, type FormEvent } from 'react';
import type { BookingCheckResult, CapacityInfo, OccupancyPoint } from '../types';
import { errorMessage, formatHours, formatTime, localDateString, localDateTime } from '../format';

export interface BookingPlannerProps {
  capacity: CapacityInfo;
  /** `POST /api/allocation/booking-check` with `{ proposedArrival }` as an ISO time. */
  check: (proposedArrival: string) => Promise<BookingCheckResult>;
  /** Expected candidate cards per hour for the day shown in the chart. */
  occupancy?: OccupancyPoint[];
  /** Saves the booking. Shown only when given; disabled while the check says BLOCK. */
  onSave?: (proposedArrival: string) => Promise<unknown> | void;
  timeZone?: string;
}

const LEVEL_CLASSES: Record<string, string> = {
  OK: 'border-green-300 bg-green-50 text-green-900',
  WARN: 'border-amber-300 bg-amber-50 text-amber-900',
  BLOCK: 'border-red-300 bg-red-50 text-red-900',
};

const formatCount = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function BookingPlanner({ capacity, check, occupancy, onSave, timeZone }: BookingPlannerProps) {
  const ids = useId();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [result, setResult] = useState<BookingCheckResult | null>(null);
  const [checkedArrival, setCheckedArrival] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const onCheck = async (e: FormEvent) => {
    e.preventDefault();
    const arrival = localDateTime(date || localDateString(new Date()), time);
    if (!arrival) {
      setError('Enter a proposed arrival time.');
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const iso = arrival.toISOString();
      setResult(await check(iso));
      setCheckedArrival(iso);
    } catch (err) {
      setResult(null);
      setError(errorMessage(err, 'Could not check the booking'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!onSave || !checkedArrival) return;
    try {
      await onSave(checkedArrival);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, 'Could not save the booking'));
    }
  };

  const budget = result?.candidateBudget ?? capacity.candidateBudget;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-slate-700">
        With current settings a candidate stays ≈ {formatHours(capacity.expectedStayHours)} h on average, so the card
        pool supports <strong>{capacity.maxCandidateSlotsPerHour} new candidates per hour</strong>.
      </p>

      <form
        onSubmit={onCheck}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
      >
        <div className="flex flex-col">
          <label htmlFor={`${ids}-date`} className="text-sm font-medium">
            Date
          </label>
          <input
            id={`${ids}-date`}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${ids}-time`} className="text-sm font-medium">
            Proposed arrival
          </label>
          <input
            id={`${ids}-time`}
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? 'Checking…' : 'Check'}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {result && (
        <div
          data-testid="booking-result"
          data-level={result.level}
          role="status"
          className={`rounded-lg border p-4 ${LEVEL_CLASSES[result.level] ?? LEVEL_CLASSES.WARN}`}
        >
          {result.level === 'OK' ? (
            <p>
              Fits: expected peak {formatCount(result.peakExpected)} cards at {formatTime(result.peakAt, timeZone)},
              within the {result.candidateBudget}-card candidate budget.
            </p>
          ) : (
            <p>
              {result.level === 'BLOCK' ? 'Blocked. ' : ''}Expected peak {formatCount(result.peakExpected)} cards at{' '}
              {formatTime(result.peakAt, timeZone)} — above the {result.candidateBudget}-card candidate budget
            </p>
          )}
          {onSave && (
            <button
              type="button"
              onClick={save}
              disabled={result.level === 'BLOCK' || saved}
              className="mt-3 rounded bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {saved ? 'Saved' : 'Save booking'}
            </button>
          )}
        </div>
      )}

      {occupancy && occupancy.length > 0 && <OccupancyChart points={occupancy} budget={budget} timeZone={timeZone} />}
    </div>
  );
}

function OccupancyChart({
  points,
  budget,
  timeZone,
}: {
  points: OccupancyPoint[];
  budget?: number;
  timeZone?: string;
}) {
  const max = Math.max(1, budget ?? 0, ...points.map((p) => p.expected)) * 1.1;
  const height = 160;
  const pct = (v: number) => `${(v / max) * 100}%`;

  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-4">
      <figcaption className="mb-3 text-sm font-medium">
        Expected candidate cards by hour{budget !== undefined ? ` vs the ${budget}-card budget` : ''}
      </figcaption>
      <div className="relative flex items-end gap-1 border-b border-slate-300" style={{ height }}>
        {budget !== undefined && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-red-500"
            style={{ bottom: pct(budget) }}
          >
            <span className="absolute -top-5 right-0 bg-white px-1 text-xs text-red-700">budget {budget}</span>
          </div>
        )}
        {points.map((p) => {
          const over = budget !== undefined && p.expected > budget;
          return (
            <div
              key={p.at}
              className={`flex-1 rounded-t ${over ? 'bg-amber-500' : 'bg-sky-500'}`}
              style={{ height: pct(p.expected) }}
              title={`${formatTime(p.at, timeZone)}: ${formatCount(Math.round(p.expected * 10) / 10)} cards`}
            />
          );
        })}
      </div>
      <div className="mt-1 flex gap-1 text-[10px] text-slate-500">
        {points.map((p) => (
          <span key={p.at} className="flex-1 text-center">
            {formatTime(p.at, timeZone).slice(0, 2)}
          </span>
        ))}
      </div>
    </figure>
  );
}
