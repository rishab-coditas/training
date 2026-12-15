'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import type { StreamStatus } from '@/modules/shell/hooks/useEventStream';
import {
  errorInfo,
  staffErrorMessage,
  type AlertItem,
  type InsideItem,
  type IssueOverride,
  type PhotoIdInput,
  type PoolState,
  type QueueItem,
  type ReceptionApi,
  type ReceptionPanel,
} from '../reception.types';
import { AlertsPanel } from './AlertsPanel';
import { BackfillForm } from './BackfillForm';
import { InsideList } from './InsideList';
import { IssueCardDialog } from './IssueCardDialog';
import { OfflineBanner } from './OfflineBanner';
import { PhotoIdDialog } from './PhotoIdDialog';
import { PoolCounter } from './PoolCounter';
import { QueueList } from './QueueList';
import { ScanBox, type ScanMode } from './ScanBox';
import { RegisterVisitorForm } from './RegisterVisitorForm';

export interface ReceptionStream {
  status: StreamStatus;
  /** From `useReceptionLive`: a panel is refetched whenever its number changes. */
  versions?: Partial<Record<ReceptionPanel, number>>;
}

export interface ReceptionConsoleProps {
  api: ReceptionApi;
  stream: ReceptionStream;
}

type Toast = { tone: 'success' | 'error'; text: string; id: number };
type IssueProblem = { visit: QueueItem; cardCode: string; reason: string; error?: string | null };
type Panel = 'none' | 'register' | 'backfill';

const TOAST_MS = 8000;
const CLOCK_MS = 30_000;

/** The reception desk: pool counter, ranked queue, scan box, alerts and the inside list. */
export function ReceptionConsole({ api, stream }: ReceptionConsoleProps) {
  const [pool, setPool] = useState<PoolState | null>(null);
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [inside, setInside] = useState<InsideItem[] | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loadErrors, setLoadErrors] = useState<Partial<Record<ReceptionPanel, string>>>({});

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<ScanMode>('ISSUE');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [issueProblem, setIssueProblem] = useState<IssueProblem | null>(null);
  const [photoId, setPhotoId] = useState<{ visit: QueueItem; error?: string | null; busy?: boolean } | null>(null);
  const [ackPending, setAckPending] = useState<string[]>([]);
  const [showInside, setShowInside] = useState(false);
  const [panel, setPanel] = useState<Panel>('none');
  const [now, setNow] = useState(() => Date.now());
  const scanRef = useRef<HTMLInputElement>(null);
  const toastId = useRef(0);

  // --- loading ---------------------------------------------------------------------------------
  const load = useCallback(
    async (which: ReceptionPanel) => {
      try {
        if (which === 'pool') setPool(await api.getPool());
        if (which === 'queue') setQueue(await api.getQueue());
        if (which === 'inside') setInside(await api.getInside());
        if (which === 'alerts') setAlerts(await api.getAlerts());
        setLoadErrors((e) => (e[which] ? { ...e, [which]: undefined } : e));
      } catch (err) {
        setLoadErrors((e) => ({ ...e, [which]: staffErrorMessage(err) }));
      }
    },
    [api],
  );
  const refresh = useCallback((...panels: ReceptionPanel[]) => panels.forEach((p) => void load(p)), [load]);

  const v = stream.versions ?? {};
  useEffect(() => void load('pool'), [load, v.pool]);
  useEffect(() => void load('queue'), [load, v.queue]);
  useEffect(() => void load('inside'), [load, v.inside]);
  useEffect(() => void load('alerts'), [load, v.alerts]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast((t) => (t?.id === toast.id ? null : t)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (tone: Toast['tone'], text: string) => setToast({ tone, text, id: ++toastId.current });

  // A selection that left the queue (issued elsewhere, denied) no longer counts.
  const selected = queue?.find((q) => q.visitId === selectedId) ?? null;

  // --- actions ---------------------------------------------------------------------------------
  async function issue(visit: QueueItem, cardCode: string, override: IssueOverride | undefined) {
    setBusy(true);
    try {
      await api.issueCard(visit.visitId, cardCode, override);
      setIssueProblem(null);
      setSelectedId(null);
      notify('success', `${cardCode} issued to ${visit.fullName}`);
      refresh('pool', 'queue', 'inside');
    } catch (err) {
      const info = errorInfo(err);
      if (info.code === 'NOT_ALLOWED_NOW' && !override) {
        setIssueProblem({ visit, cardCode, reason: info.message });
      } else if (override) {
        setIssueProblem((p) => (p ? { ...p, error: staffErrorMessage(err) } : p));
      } else if (info.code === 'CARD_NOT_AVAILABLE') {
        notify('error', `Card ${cardCode} is already issued — scan another`);
      } else if (info.code === 'CARD_NOT_FOUND') {
        notify('error', `Card ${cardCode} is not registered — scan another`);
      } else if (info.code === 'VISIT_HAS_CARD') {
        notify('error', `${visit.fullName} already has a card`);
      } else {
        notify('error', staffErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }

  async function returnCard(cardCode: string) {
    setBusy(true);
    try {
      const res = await api.checkOut(cardCode);
      const overdue = res?.overdueMinutes ?? 0;
      notify('success', overdue > 0 ? `${cardCode} returned, ${overdue} min overdue` : `${cardCode} returned`);
      refresh('pool', 'queue', 'inside', 'alerts');
    } catch (err) {
      const info = errorInfo(err);
      if (info.code === 'CARD_NOT_ISSUED') notify('error', `Card ${cardCode} is not issued to anyone`);
      else if (info.code === 'CARD_NOT_FOUND') notify('error', `Card ${cardCode} is not registered`);
      else notify('error', staffErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function onScan(cardCode: string) {
    if (busy) return;
    if (mode === 'RETURN') return void returnCard(cardCode);
    if (!selected) return notify('error', 'Select a visitor first');
    void issue(selected, cardCode, undefined);
  }

  async function submitPhotoId(input: PhotoIdInput) {
    if (!photoId) return;
    const visit = photoId.visit;
    setPhotoId({ visit, busy: true });
    try {
      await api.photoId(visit.visitId, input);
      setPhotoId(null);
      notify('success', `Photo ID checked for ${visit.fullName}`);
      refresh('queue', 'pool');
    } catch (err) {
      setPhotoId({ visit, error: staffErrorMessage(err) });
    }
  }

  async function acknowledge(id: string) {
    setAckPending((ids) => [...ids, id]);
    try {
      await api.ack(id);
      setAlerts((list) => list.filter((a) => a.id !== id));
    } catch (err) {
      notify('error', staffErrorMessage(err));
    } finally {
      setAckPending((ids) => ids.filter((x) => x !== id));
    }
  }

  function select(visitId: string) {
    setSelectedId(visitId);
    scanRef.current?.focus();
  }

  const dialogOpen = issueProblem != null || photoId != null || panel !== 'none';
  const loadErrorText = Object.values(loadErrors).filter(Boolean)[0];

  // --- layout ----------------------------------------------------------------------------------
  return (
    <div className="flex flex-col gap-4 text-lg">
      <OfflineBanner status={stream.status} />
      {loadErrorText && <Alert tone="warning">Could not refresh: {loadErrorText}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <PoolCounter state={pool} live={stream.status} />
        <AlertsPanel alerts={alerts} onAck={(id) => void acknowledge(id)} pendingIds={ackPending} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="queue-heading" className="flex flex-col gap-2">
          <h2 id="queue-heading" className="text-lg font-semibold">
            Waiting queue
          </h2>
          {queue == null ? (
            <p className="text-slate-600">Loading…</p>
          ) : (
            <QueueList items={queue} selectedId={selectedId} onSelect={select} />
          )}
        </section>

        <div className="flex flex-col gap-3">
          <ScanBox onScan={onScan} mode={mode} onModeChange={setMode} disabled={dialogOpen} inputRef={scanRef} />
          <p className="text-base">
            {mode === 'ISSUE' ? (
              selected ? (
                <>
                  Issuing to <strong>{selected.fullName}</strong>
                </>
              ) : (
                'Issue mode: select a visitor in the queue, then scan a card.'
              )
            ) : (
              'Return mode: scan a card to check the visitor out.'
            )}
          </p>
          {selected?.decision.action === 'VERIFY' && (
            <Button variant="secondary" onClick={() => setPhotoId({ visit: selected })}>
              Check photo ID
            </Button>
          )}
          {toast && (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className={
                toast.tone === 'error'
                  ? 'rounded-lg border border-red-300 bg-red-50 px-4 py-3 font-semibold text-red-900'
                  : 'rounded-lg border border-green-300 bg-green-50 px-4 py-3 font-semibold text-green-900'
              }
            >
              {toast.text}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" aria-expanded={showInside} onClick={() => setShowInside((s) => !s)}>
          Inside now{inside ? ` (${inside.length})` : ''}
        </Button>
        {api.checkIn && (
          <Button variant="secondary" onClick={() => setPanel('register')}>
            Register visitor
          </Button>
        )}
        {api.backfill && (
          <Button variant="secondary" onClick={() => setPanel('backfill')}>
            Backfill
          </Button>
        )}
      </div>

      {showInside && (
        <section aria-labelledby="inside-heading" className="flex flex-col gap-2">
          <h2 id="inside-heading" className="text-lg font-semibold">
            Inside now
          </h2>
          {inside == null ? <p className="text-slate-600">Loading…</p> : <InsideList items={inside} now={now} />}
        </section>
      )}

      {issueProblem && (
        <IssueCardDialog
          open
          visitorName={issueProblem.visit.fullName}
          cardCode={issueProblem.cardCode}
          reason={issueProblem.reason}
          busy={busy}
          error={issueProblem.error}
          onClose={() => setIssueProblem(null)}
          onOverride={(reason) => void issue(issueProblem.visit, issueProblem.cardCode, { override: true, reason })}
        />
      )}

      {photoId && (
        <PhotoIdDialog
          open
          visitorName={photoId.visit.fullName}
          busy={photoId.busy}
          error={photoId.error}
          onClose={() => setPhotoId(null)}
          onSubmit={(input) => void submitPhotoId(input)}
        />
      )}

      {api.checkIn && (
        <Dialog
          open={panel === 'register'}
          title="Register visitor"
          onClose={() => setPanel('none')}
          className="max-w-xl"
        >
          <RegisterVisitorForm onSubmit={api.checkIn} onRegistered={() => refresh('queue', 'pool')} />
        </Dialog>
      )}

      {api.backfill && (
        <Dialog
          open={panel === 'backfill'}
          title="Backfill from the paper register"
          onClose={() => setPanel('none')}
          className="max-w-5xl"
        >
          <BackfillForm onSubmit={api.backfill} onSaved={() => refresh('pool', 'inside')} />
        </Dialog>
      )}
    </div>
  );
}
