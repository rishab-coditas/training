'use client';

import { useId, useState, type FormEvent } from 'react';
import { ROUND_TYPES, validateRoundSequence, type RoundType } from '@vr/shared';
import type { PendingWalkIn, WalkInRoundInput } from '../types';
import { errorMessage, localDateString, localDateTime } from '../format';

export interface WalkInApprovalsProps {
  pending: PendingWalkIn[];
  onApprove: (candidateId: string, rounds: WalkInRoundInput[]) => Promise<unknown> | void;
  onReject: (candidateId: string, reason: string) => Promise<unknown> | void;
  /** Interview date for the rounds (`YYYY-MM-DD`). Defaults to today in the browser's zone. */
  date?: string;
}

interface RoundRow {
  key: number;
  roundType: RoundType;
  start: string;
  end: string;
  panel: string;
}

type Open = { id: string; mode: 'approve' | 'reject' } | null;

export function WalkInApprovals({ pending, onApprove, onReject, date }: WalkInApprovalsProps) {
  const [open, setOpen] = useState<Open>(null);

  if (pending.length === 0) {
    return <p className="text-sm text-slate-500">No walk-ins are waiting for approval.</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {pending.map((w) => (
        <li key={w.id} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{w.fullName}</p>
              <p className="text-sm text-slate-600">
                <span>••••{w.phoneLast4}</span> · <span>waiting {w.waitingMinutes} min</span>
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOpen({ id: w.id, mode: 'approve' })}
                className="rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => setOpen({ id: w.id, mode: 'reject' })}
                className="rounded border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700"
              >
                Reject
              </button>
            </div>
          </div>
          {open?.id === w.id && open.mode === 'approve' && (
            <ApproveForm candidateId={w.id} date={date} onApprove={onApprove} onClose={() => setOpen(null)} />
          )}
          {open?.id === w.id && open.mode === 'reject' && (
            <RejectForm candidateId={w.id} onReject={onReject} onClose={() => setOpen(null)} />
          )}
        </li>
      ))}
    </ul>
  );
}

let rowKey = 0;
const newRow = (roundType: RoundType): RoundRow => ({ key: ++rowKey, roundType, start: '', end: '', panel: '' });

function ApproveForm({
  candidateId,
  date,
  onApprove,
  onClose,
}: {
  candidateId: string;
  date?: string;
  onApprove: WalkInApprovalsProps['onApprove'];
  onClose: () => void;
}) {
  const baseId = useId();
  const [rows, setRows] = useState<RoundRow[]>(() => [newRow('LVL1')]);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const update = (key: number, patch: Partial<RoundRow>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = () =>
    setRows((rs) => {
      const used = new Set(rs.map((r) => r.roundType));
      const next = ROUND_TYPES.find((t) => !used.has(t)) ?? 'HR';
      return [...rs, newRow(next)];
    });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const day = date ?? localDateString(new Date());
    const slots = rows.map((r) => ({
      roundType: r.roundType,
      scheduledStart: localDateTime(day, r.start),
      scheduledEnd: localDateTime(day, r.end),
    }));
    if (slots.some((s) => !s.scheduledStart || !s.scheduledEnd)) {
      setProblems(['Enter a start and end time for every round.']);
      return;
    }
    const valid = slots.map((s) => ({ ...s, scheduledStart: s.scheduledStart!, scheduledEnd: s.scheduledEnd! }));
    const found = validateRoundSequence(valid);
    if (found.length > 0) {
      setProblems(found.map((p) => p.message));
      return;
    }
    setProblems([]);
    setBusy(true);
    try {
      await onApprove(
        candidateId,
        valid.map((s, i) => ({
          roundType: s.roundType,
          scheduledStart: s.scheduledStart.toISOString(),
          scheduledEnd: s.scheduledEnd.toISOString(),
          ...(rows[i]!.panel.trim() ? { panel: rows[i]!.panel.trim() } : {}),
        })),
      );
      onClose();
    } catch (err) {
      setProblems([errorMessage(err, 'Could not approve the walk-in')]);
    } finally {
      setBusy(false);
    }
  };

  const input = 'rounded border border-slate-300 px-2 py-1 text-sm';

  return (
    <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3">
      {rows.map((r, i) => {
        const id = `${baseId}-${r.key}`;
        return (
          <fieldset key={r.key} className="flex flex-wrap items-end gap-2">
            <legend className="sr-only">Round {i + 1}</legend>
            <div className="flex flex-col">
              <label htmlFor={`${id}-type`} className="text-xs text-slate-600">
                Round type
              </label>
              <select
                id={`${id}-type`}
                value={r.roundType}
                onChange={(e) => update(r.key, { roundType: e.target.value as RoundType })}
                className={input}
              >
                {ROUND_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col">
              <label htmlFor={`${id}-start`} className="text-xs text-slate-600">
                Start
              </label>
              <input
                id={`${id}-start`}
                type="time"
                value={r.start}
                onChange={(e) => update(r.key, { start: e.target.value })}
                className={input}
              />
            </div>
            <div className="flex flex-col">
              <label htmlFor={`${id}-end`} className="text-xs text-slate-600">
                End
              </label>
              <input
                id={`${id}-end`}
                type="time"
                value={r.end}
                onChange={(e) => update(r.key, { end: e.target.value })}
                className={input}
              />
            </div>
            <div className="flex flex-col">
              <label htmlFor={`${id}-panel`} className="text-xs text-slate-600">
                Panel
              </label>
              <input
                id={`${id}-panel`}
                value={r.panel}
                onChange={(e) => update(r.key, { panel: e.target.value })}
                className={input}
              />
            </div>
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                className="rounded px-2 py-1 text-sm text-slate-600 underline"
              >
                Remove round {i + 1}
              </button>
            )}
          </fieldset>
        );
      })}

      {problems.length > 0 && (
        <ul role="alert" className="list-disc pl-5 text-sm text-red-700">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={addRow}
          disabled={rows.length >= ROUND_TYPES.length}
          className="rounded border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50"
        >
          Add round
        </button>
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Save approval
        </button>
        <button type="button" onClick={onClose} className="rounded px-3 py-1.5 text-sm text-slate-600 underline">
          Cancel
        </button>
      </div>
    </form>
  );
}

function RejectForm({
  candidateId,
  onReject,
  onClose,
}: {
  candidateId: string;
  onReject: WalkInApprovalsProps['onReject'];
  onClose: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onReject(candidateId, reason.trim());
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not reject the walk-in'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
      <label htmlFor={id} className="text-sm font-medium">
        Reason
      </label>
      <textarea
        id={id}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        className="rounded border border-slate-300 px-2 py-1 text-sm"
      />
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!reason.trim() || busy}
          className="rounded bg-red-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Confirm reject
        </button>
        <button type="button" onClick={onClose} className="rounded px-3 py-1.5 text-sm text-slate-600 underline">
          Cancel
        </button>
      </div>
    </form>
  );
}
