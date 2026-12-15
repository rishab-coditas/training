import type { Actor } from '../../lib/types';

export const AUDIT_ACTIONS = [
  'LOGIN_SUCCEEDED',
  'LOGIN_FAILED',
  'ACCOUNT_LOCKED',
  'USER_CREATED',
  'USER_UPDATED',
  'SETTINGS_UPDATED',
  'IMPORT_COMPLETED',
  'CANDIDATE_VERIFIED_QR',
  'CANDIDATE_VERIFIED_PHOTO_ID',
  'VERIFICATION_FAILED',
  'VISIT_CHECKED_IN',
  'VISIT_CHECKED_OUT',
  'VISIT_BACKFILLED',
  'VISIT_DENIED',
  'CARD_REGISTERED',
  'CARD_ISSUED',
  'CARD_RETURNED',
  'CARD_MARKED_LOST',
  'CARD_MARKED_FOUND',
  'CARD_RETIRED',
  'ROUND_RESULT_RECORDED',
  'WALK_IN_REQUESTED',
  'WALK_IN_APPROVED',
  'WALK_IN_REJECTED',
  'CANDIDATE_CANCELLED',
  'NO_SHOW_MARKED',
  'RETENTION_PURGED',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditEntry {
  actor: Actor;
  action: AuditAction;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown>;
}

export interface AuditRow {
  actorUserId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown>;
  createdAt: Date;
}

export interface AuditQuery {
  from?: Date;
  to?: Date;
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  page?: number;
  pageSize?: number;
}

/** What other modules depend on. */
export interface AuditRecorder {
  record(entry: AuditEntry, tx?: unknown): Promise<unknown>;
}
