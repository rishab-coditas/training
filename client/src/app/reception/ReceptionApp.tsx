'use client';

import type { BackfillBody, CheckInBody, CheckOutBody, IssueCardBody, VisitPhotoIdBody } from '@vr/shared';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import type { CheckInResponse } from '@/modules/kiosk/kiosk.types';
import { ReceptionConsole } from '@/modules/reception/components/ReceptionConsole';
import { useReceptionLive } from '@/modules/reception/hooks/useReceptionLive';
import type { AlertItem, PoolState, QueueItem, ReceptionApi } from '@/modules/reception/reception.types';

const enc = encodeURIComponent;

// Server wire shapes (see server/src/modules/visitors/visitors.service.ts listQueue / listInside).
interface QueueRow extends Omit<QueueItem, 'visitId'> {
  id: string;
}
interface InsideRow {
  id: string;
  fullName: string;
  visitorType: string;
  cardCode: string | null;
  checkedInAt: string;
  expectedExitAt: string | null;
  currentRound?: { type: string } | null;
}

const receptionApi: ReceptionApi = {
  getPool: async () => (await api.get<{ state: PoolState }>('/allocation/pool')).state,
  getQueue: async () =>
    (await api.get<{ queue: QueueRow[] }>('/visits/queue')).queue.map(({ id, ...q }) => ({ ...q, visitId: id })),
  getInside: async () =>
    (await api.get<{ inside: InsideRow[] }>('/visits/inside')).inside.map((v) => ({
      visitId: v.id,
      fullName: v.fullName,
      visitorType: v.visitorType,
      cardCode: v.cardCode ?? '',
      checkedInAt: v.checkedInAt,
      dueBackAt: v.expectedExitAt,
      currentRound: v.currentRound?.type ?? null,
    })),
  getAlerts: async () => (await api.get<{ notifications: AlertItem[] }>('/notifications')).notifications,
  issueCard: (visitId, cardCode, override) =>
    api.post(`/visits/${enc(visitId)}/issue-card`, { cardCode, ...override } satisfies IssueCardBody),
  checkOut: (cardCode) =>
    api.post<{ overdueMinutes?: number }>('/visits/check-out', { cardCode } satisfies CheckOutBody),
  photoId: (visitId, input) => api.post(`/visits/${enc(visitId)}/photo-id`, input satisfies VisitPhotoIdBody),
  ack: (id) => api.post(`/notifications/${enc(id)}/ack`, {}),
  checkIn: (body) => api.post<CheckInResponse>('/visits/check-in', body satisfies CheckInBody),
  backfill: (entries) => api.post('/visits/backfill', { entries } satisfies BackfillBody),
};

export function ReceptionApp({ user }: { user: SessionUser }) {
  const live = useReceptionLive();
  return (
    <AppLayout user={user} title="Reception" liveStatus={live.status}>
      <ReceptionConsole api={receptionApi} stream={live} />
    </AppLayout>
  );
}
