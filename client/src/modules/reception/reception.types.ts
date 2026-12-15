import type { VisitPhotoIdBody, VisitorType } from '@vr/shared';
import type { CheckInRequest, CheckInResponse } from '@/modules/kiosk/kiosk.types';

// Wire types from the API. Enum-like fields stay `string` so unknown values from a newer server
// still render; components map them with a fallback.

/** `state` of `GET /api/allocation/pool` */
export interface PoolState {
  totalCards: number;
  inUse: number;
  physicallyAvailable: number;
  reservedRaw: number;
  /** Held for candidates due soon ("Held"). */
  reserved: number;
  freeForOthers: number;
}

/** One row of `GET /api/visits/queue`, already ranked by the server. */
export interface QueueItem {
  visitId: string;
  fullName: string;
  visitorType: string;
  priorityTier: number;
  decision: { action: string; reason?: string };
  waitEstimateMinutes: number | null;
}

/** One row of `GET /api/visits/inside`. */
export interface InsideItem {
  visitId: string;
  fullName: string;
  visitorType: string;
  cardCode: string;
  checkedInAt: string;
  dueBackAt: string | null;
  /** Current interview round for candidates, e.g. "LVL2". */
  currentRound?: string | null;
}

/** An open notification from `GET /api/notifications`. */
export interface AlertItem {
  id: string;
  type: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

export interface IssueOverride {
  override: true;
  reason: string;
}

/** `POST /api/visits/:id/photo-id`, from the shared request contract. */
export type PhotoIdInput = VisitPhotoIdBody;

/** Row of the paper-register backfill (`POST /api/visits/backfill`). */
export interface BackfillEntry {
  fullName: string;
  visitorType: VisitorType;
  cardCode: string;
  checkedInAt: string;
  checkedOutAt?: string;
}

export interface ReceptionApi {
  getPool: () => Promise<PoolState>;
  getQueue: () => Promise<QueueItem[]>;
  getInside: () => Promise<InsideItem[]>;
  getAlerts: () => Promise<AlertItem[]>;
  issueCard: (visitId: string, cardCode: string, override?: IssueOverride) => Promise<unknown>;
  checkOut: (cardCode: string) => Promise<{ overdueMinutes?: number } | null>;
  photoId: (visitId: string, input: PhotoIdInput) => Promise<unknown>;
  ack: (notificationId: string) => Promise<unknown>;
  /** Register a visitor at the desk; the "Register visitor" button is hidden without it. */
  checkIn?: (body: CheckInRequest) => Promise<CheckInResponse>;
  /** Paper-register entry; the "Backfill" button is hidden without it. */
  backfill?: (entries: BackfillEntry[]) => Promise<unknown>;
}

export type ReceptionPanel = 'pool' | 'queue' | 'inside' | 'alerts';

/** Duck-typed API error (ApiError or anything with the same fields). */
export function errorInfo(err: unknown): { status?: number; code?: string; message: string; fields?: string[] } {
  const e = (err ?? {}) as { status?: unknown; code?: unknown; message?: unknown; fields?: unknown };
  return {
    status: typeof e.status === 'number' ? e.status : undefined,
    code: typeof e.code === 'string' ? e.code : undefined,
    message: typeof e.message === 'string' && e.message ? e.message : 'Something went wrong',
    fields: Array.isArray(e.fields) ? e.fields.map(String) : undefined,
  };
}

/** Staff-facing text for an error: the server message, or a plain network message. */
export function staffErrorMessage(err: unknown): string {
  const info = errorInfo(err);
  if (info.status === 0 || info.code === 'NETWORK') return 'Cannot reach the server. Check the network connection.';
  if (info.code === 'INTERNAL') return 'Something went wrong on the server. Please try again.';
  return info.message;
}

export const VISITOR_TYPE_LABELS: Record<string, string> = {
  CANDIDATE: 'Candidate',
  VENDOR: 'Vendor',
  OTHER: 'Other',
};

export const visitorTypeLabel = (type: string) => VISITOR_TYPE_LABELS[type] ?? type;
