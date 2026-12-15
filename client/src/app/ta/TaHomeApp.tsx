'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { ApproveWalkInBody, ReasonBody } from '@vr/shared';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import { useEventStream } from '@/modules/shell/hooks/useEventStream';
import type { SessionUser } from '@/modules/shell/roles';
import { TaNav } from '@/modules/ta-portal/components/TaNav';
import { TodaySchedule } from '@/modules/ta-portal/components/TodaySchedule';
import { WalkInApprovals } from '@/modules/ta-portal/components/WalkInApprovals';
import { asList, useRemote } from '@/modules/ta-portal/hooks/useRemote';
import { pendingWalkIns } from '@/modules/ta-portal/schedule';
import type { ScheduleCandidate, WalkInRoundInput } from '@/modules/ta-portal/types';

/** A short two-tone chime; browsers may block audio until the user has interacted with the page. */
function chime() {
  try {
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.15);
    });
    setTimeout(() => void ctx.close(), 1000);
  } catch {
    // Sound is a nicety; the toast still shows.
  }
}

const nameOf = (data: unknown) =>
  data && typeof data === 'object' && 'payload' in data && data.payload && typeof data.payload === 'object'
    ? (data.payload as Record<string, unknown>)
    : ((data ?? {}) as Record<string, unknown>);

export function TaHomeApp({ user }: { user: SessionUser }) {
  const today = useRemote(async () => {
    const candidates = asList<ScheduleCandidate>(await api.get('/interviews/today'), 'candidates');
    return { candidates, pending: pendingWalkIns(candidates, new Date()) };
  });
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  const showToast = (text: string, tone: 'info' | 'error') => {
    setToast({ text, tone });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 10_000);
  };

  const { status } = useEventStream('/api/notifications/stream', {
    WALK_IN_APPROVAL_NEEDED: (data) => {
      const p = nameOf(data);
      showToast(`Walk-in waiting for approval${typeof p.fullName === 'string' ? `: ${p.fullName}` : ''}`, 'info');
      chime();
      void today.reload();
    },
    IMPORT_FAILED: (data) => {
      const p = nameOf(data);
      showToast(
        `A schedule import had errors${typeof p.batchId === 'string' ? ` (batch ${p.batchId})` : ''}. Check the import page.`,
        'error',
      );
    },
  });

  const approve = async (id: string, rounds: WalkInRoundInput[]) => {
    await api.post(`/interviews/walk-ins/${encodeURIComponent(id)}/approve`, { rounds } satisfies ApproveWalkInBody);
    await today.reload();
  };
  const reject = async (id: string, reason: string) => {
    await api.post(`/interviews/walk-ins/${encodeURIComponent(id)}/reject`, { reason } satisfies ReasonBody);
    await today.reload();
  };

  return (
    <AppLayout user={user} liveStatus={status} title="Visitor Registry · TA">
      <TaNav current="/ta" />
      {toast && (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className={`fixed right-4 top-16 z-10 max-w-sm rounded-lg p-4 shadow-lg ${
            toast.tone === 'error' ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'
          }`}
        >
          <p>{toast.text}</p>
          <button type="button" onClick={() => setToast(null)} className="mt-2 text-sm underline">
            Dismiss
          </button>
        </div>
      )}
      {today.error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {today.error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h1 className="text-xl font-semibold">Today&apos;s schedule</h1>
            <Link href="/ta/import" className="text-sm text-blue-700 underline">
              Import a schedule
            </Link>
          </div>
          {today.data ? (
            <TodaySchedule candidates={today.data.candidates} />
          ) : (
            <p className="text-slate-500">Loading…</p>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-xl font-semibold">Walk-ins to approve</h2>
          {today.data && <WalkInApprovals pending={today.data.pending} onApprove={approve} onReject={reject} />}
        </section>
      </div>
    </AppLayout>
  );
}
