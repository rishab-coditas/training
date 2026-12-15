'use client';

import type { RoundResultBody } from '@vr/shared';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { RoundResultControl } from '@/modules/ta-portal/components/RoundResultControl';
import { TaNav } from '@/modules/ta-portal/components/TaNav';
import { asList, useRemote } from '@/modules/ta-portal/hooks/useRemote';
import { formatTime } from '@/modules/ta-portal/format';
import { currentRound, roundAfter } from '@/modules/ta-portal/schedule';
import type { ScheduleCandidate } from '@/modules/ta-portal/types';

const HIDDEN = new Set(['CANCELLED', 'WALK_IN_PENDING', 'NO_SHOW']);

export function RoundsApp({ user }: { user: SessionUser }) {
  const interviewer = user.role === 'INTERVIEWER';
  const today = useRemote(async () => asList<ScheduleCandidate>(await api.get('/interviews/today'), 'candidates'));

  // Interviewers see only rounds on their own panel (matched by name, a pilot simplification).
  const rows = (today.data ?? [])
    .filter((c) => !HIDDEN.has(c.status))
    .map((c) => ({ candidate: c, round: currentRound(c) }))
    .filter(
      ({ round }) => !interviewer || (round?.panel ?? '').trim().toLowerCase() === user.name.trim().toLowerCase(),
    );

  const record = async (roundId: string, result: RoundResultBody['result']) => {
    const res = await api.post(`/interviews/rounds/${encodeURIComponent(roundId)}/result`, {
      result,
    } satisfies RoundResultBody);
    void today.reload();
    return res;
  };

  return (
    <AppLayout user={user} title={interviewer ? 'Visitor Registry · Interviews' : 'Visitor Registry · TA'}>
      <TaNav current="/ta/rounds" interviewerOnly={interviewer} />
      <h1 className="mb-4 text-xl font-semibold">{interviewer ? 'My rounds today' : 'Rounds today'}</h1>
      {today.error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {today.error}
        </p>
      )}
      {!today.data && !today.error && <p className="text-slate-500">Loading…</p>}
      {today.data && rows.length === 0 && <p className="text-slate-500">No rounds to record.</p>}
      <ul className="flex max-w-3xl flex-col gap-3">
        {rows.map(({ candidate, round }) => {
          const next = round ? roundAfter(candidate, round) : null;
          return (
            <li key={candidate.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{candidate.fullName}</p>
                {round ? (
                  <p className="text-sm text-slate-600">
                    {round.roundType} at {formatTime(round.scheduledStart)}
                    {round.panel ? ` · ${round.panel}` : ''}
                    {round.result === 'HOLD' ? ' · on hold' : ''}
                  </p>
                ) : (
                  <p className="text-sm text-slate-600">All rounds decided</p>
                )}
              </div>
              {round && (
                <RoundResultControl
                  roundId={round.id}
                  candidateCheckedIn={candidate.status === 'CHECKED_IN'}
                  onRecord={record}
                  nextRound={next}
                />
              )}
            </li>
          );
        })}
      </ul>
    </AppLayout>
  );
}
