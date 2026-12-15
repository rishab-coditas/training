'use client';

import { useState } from 'react';
import { errorMessage, formatTime } from '../format';

type Decision = 'PASS' | 'REJECT' | 'HOLD';

export interface NextRoundInfo {
  roundType: string;
  scheduledStart: string;
}

export interface RoundResultControlProps {
  roundId: string;
  candidateCheckedIn: boolean;
  onRecord: (roundId: string, result: Decision) => Promise<unknown>;
  /** The round after this one, shown in the "Saved" feedback after a PASS or HOLD. */
  nextRound?: NextRoundInfo | null;
  timeZone?: string;
}

const NOT_ARRIVED = 'Candidate has not arrived';

export function RoundResultControl({
  roundId,
  candidateCheckedIn,
  onRecord,
  nextRound,
  timeZone,
}: RoundResultControlProps) {
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Decision | null>(null);
  const [error, setError] = useState<string | null>(null);

  const disabled = !candidateCheckedIn || busy;

  const record = async (result: Decision) => {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      await onRecord(roundId, result);
      setSaved(result);
      setConfirmingReject(false);
    } catch (err) {
      setError(errorMessage(err, 'Could not save the result'));
    } finally {
      setBusy(false);
    }
  };

  const button = 'rounded px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2" title={candidateCheckedIn ? undefined : NOT_ARRIVED}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => record('PASS')}
          className={`${button} bg-green-600 text-white`}
        >
          Pass
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setConfirmingReject(true)}
          className={`${button} bg-red-600 text-white`}
        >
          Reject
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => record('HOLD')}
          className={`${button} bg-amber-500 text-white`}
        >
          Hold
        </button>
      </div>

      {!candidateCheckedIn && <p className="text-xs text-slate-500">{NOT_ARRIVED}</p>}

      {confirmingReject && (
        <div
          role="alertdialog"
          aria-label="Confirm rejection"
          className="rounded border border-red-200 bg-red-50 p-3 text-sm"
        >
          <p>This candidate will be asked to return their card.</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => record('REJECT')}
              className={`${button} bg-red-600 text-white`}
            >
              Confirm reject
            </button>
            <button
              type="button"
              onClick={() => setConfirmingReject(false)}
              className={`${button} border border-slate-300 bg-white`}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {saved && (
        <p role="status" className="text-sm text-green-700">
          {saved !== 'REJECT' && nextRound
            ? `Saved. Next round: ${nextRound.roundType} at ${formatTime(nextRound.scheduledStart, timeZone)}`
            : 'Saved.'}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
