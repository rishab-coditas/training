import type { Role } from '@vr/shared';

export const NOTIFICATION_TYPES = [
  'WALK_IN_APPROVAL_NEEDED',
  'WALK_IN_DECIDED',
  'CARD_RETURN_EXPECTED',
  'CARD_OVERDUE',
  'CARD_POOL_LOW',
  'NO_SHOW_RELEASED',
  'IMPORT_FAILED',
  'VERIFICATION_FAILED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Sent but never stored. */
export type LiveEventType = 'POOL_STATE_CHANGED' | 'QUEUE_CHANGED' | 'NOTIFICATION_ACKED';

export interface LiveEvent {
  type: NotificationType | LiveEventType | string;
  data: unknown;
}

export interface NotifyInput {
  type: NotificationType;
  audienceRoles: readonly Role[];
  entityKey: string;
  payload: Record<string, unknown>;
}

export interface NotificationRow extends NotifyInput {
  id: string;
  createdAt: Date;
  acknowledgedBy: string | null;
  acknowledgedAt: Date | null;
}

export interface Broadcaster {
  publish(event: LiveEvent, roles: readonly Role[]): void;
}

/** What other modules depend on. */
export interface Notifier {
  notify(input: NotifyInput): Promise<unknown>;
  publishLive(event: LiveEvent, roles: readonly Role[]): void;
}
