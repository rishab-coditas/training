'use client';

import { useEffect, useMemo, useState } from 'react';
import { useEventStream, type EventHandlers, type StreamStatus } from '@/modules/shell/hooks/useEventStream';
import type { ReceptionPanel } from '../reception.types';

export const NOTIFICATIONS_STREAM_URL = '/api/notifications/stream';
export const POLL_INTERVAL_MS = 60_000;

const ALL: readonly ReceptionPanel[] = ['pool', 'queue', 'inside', 'alerts'];

/** Which panels to refetch for each live event (spec R11). */
export const EVENT_PANELS: Record<string, readonly ReceptionPanel[]> = {
  // Cards issued or returned: counts change, queue decisions may change, the inside list changes.
  POOL_STATE_CHANGED: ['pool', 'queue', 'inside'],
  QUEUE_CHANGED: ['queue', 'inside'],
  NOTIFICATION_ACKED: ['alerts'],
  CARD_OVERDUE: ['alerts'],
  CARD_RETURN_EXPECTED: ['alerts', 'inside'],
  CARD_POOL_LOW: ['alerts'],
  NO_SHOW_RELEASED: ['alerts', 'pool', 'queue'],
  WALK_IN_DECIDED: ['alerts', 'queue'],
  WALK_IN_APPROVAL_NEEDED: ['alerts'],
  VERIFICATION_FAILED: ['alerts', 'queue'],
};

export type PanelVersions = Record<ReceptionPanel, number>;

export interface ReceptionLive {
  status: StreamStatus;
  /** Bumped whenever a panel should be refetched; pass to `ReceptionConsole` as `stream.versions`. */
  versions: PanelVersions;
}

export interface UseReceptionLiveOptions {
  /** `null` disables the event stream (polling still runs). */
  url?: string | null;
  pollMs?: number;
}

const bump = (v: PanelVersions, panels: readonly ReceptionPanel[]): PanelVersions => {
  const next = { ...v };
  for (const p of panels) next[p] += 1;
  return next;
};

/**
 * Live updates for the reception console: the notifications SSE stream decides which panel to refetch,
 * and a 60 s poll refetches everything as a safety net. Missed events are caught up after a reconnect.
 */
export function useReceptionLive({
  url = NOTIFICATIONS_STREAM_URL,
  pollMs = POLL_INTERVAL_MS,
}: UseReceptionLiveOptions = {}): ReceptionLive {
  const [versions, setVersions] = useState<PanelVersions>({ pool: 0, queue: 0, inside: 0, alerts: 0 });

  const handlers = useMemo<EventHandlers>(
    () =>
      Object.fromEntries(
        Object.entries(EVENT_PANELS).map(([type, panels]) => [type, () => setVersions((v) => bump(v, panels))]),
      ),
    [],
  );
  const { status } = useEventStream(url, handlers);

  // After a reconnect, refetch everything: events sent while we were away are lost.
  const [prevStatus, setPrevStatus] = useState(status);
  if (status !== prevStatus) {
    setPrevStatus(status);
    if (status === 'open' && prevStatus === 'reconnecting') setVersions((v) => bump(v, ALL));
  }

  useEffect(() => {
    const timer = setInterval(() => setVersions((v) => bump(v, ALL)), pollMs);
    return () => clearInterval(timer);
  }, [pollMs]);

  return { status, versions };
}
