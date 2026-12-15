import type { Role } from '@vr/shared';
import type { Actor, Clock } from '../../lib/types';
import type { Broadcaster, LiveEvent, NotificationRow, NotifyInput } from './notifications.types';

const DEDUPE_MINUTES = 10;
const PII_KEYS = new Set(['phone', 'email', 'mobile']);
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
// A phone number: 10–13 digits, optionally +, spaces or hyphens between digits, standing on its own.
// The word-character guards keep IDs such as UUIDs and WALKIN-20261215-10 from matching.
const PHONE_RE = /(?<![\w-])\+?\d(?:[\s-]?\d){9,12}(?![\w-])/;

export interface NotificationsRepo {
  insert(n: NotifyInput & { createdAt: Date }): Promise<NotificationRow>;
  findRecentOpen(type: string, entityKey: string, since: Date): Promise<NotificationRow | null>;
  findById(id: string): Promise<NotificationRow | null>;
  acknowledge(id: string, by: string, at: Date): Promise<NotificationRow>;
  listOpenForRole(role: Role): Promise<NotificationRow[]>;
}

/** True when the payload carries a full phone number or email (keys or values). */
function containsPersonalData(v: unknown): boolean {
  if (typeof v === 'string') return EMAIL_RE.test(v) || PHONE_RE.test(v);
  if (Array.isArray(v)) return v.some(containsPersonalData);
  if (v && typeof v === 'object') {
    return Object.entries(v).some(([k, x]) => PII_KEYS.has(k.toLowerCase()) || containsPersonalData(x));
  }
  return false;
}

export function createNotificationsService(deps: {
  notificationsRepo: NotificationsRepo;
  broadcaster: Broadcaster;
  clock: Clock;
}) {
  const { notificationsRepo: repo, broadcaster, clock } = deps;

  return {
    async notify(input: NotifyInput): Promise<NotificationRow> {
      if (containsPersonalData(input.payload)) {
        throw new Error('Notification payload must not contain personal data (full phone or email)');
      }
      const now = clock.now();
      const since = new Date(now.getTime() - DEDUPE_MINUTES * 60_000);
      const existing = await repo.findRecentOpen(input.type, input.entityKey, since);
      if (existing) return existing;

      const row = await repo.insert({ ...input, createdAt: now });
      broadcaster.publish({ type: row.type, data: row }, row.audienceRoles);
      return row;
    },

    async acknowledge(id: string, actor: Actor): Promise<NotificationRow | null> {
      const row = await repo.findById(id);
      if (!row) return null;
      if (row.acknowledgedAt) return row;
      const updated = await repo.acknowledge(id, actor.id ?? 'SYSTEM', clock.now());
      broadcaster.publish({ type: 'NOTIFICATION_ACKED', data: { id } }, row.audienceRoles);
      return updated;
    },

    listOpen(role: Role) {
      return repo.listOpenForRole(role);
    },

    publishLive(event: LiveEvent, roles: readonly Role[]) {
      broadcaster.publish(event, roles);
    },
  };
}

export type NotificationsService = ReturnType<typeof createNotificationsService>;
