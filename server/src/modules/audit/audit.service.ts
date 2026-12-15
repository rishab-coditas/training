import type { Clock } from '../../lib/types';
import { redact } from './audit.redact';
import type { AuditEntry, AuditQuery, AuditRow } from './audit.types';

export interface AuditRepo {
  insert(row: AuditRow, tx?: unknown): Promise<unknown>;
  find(q: Required<Pick<AuditQuery, 'page' | 'pageSize'>> & AuditQuery): Promise<{ items: unknown[]; total: number }>;
  anonymiseOlderThan(cutoff: Date): Promise<number>;
}

const MAX_PAGE_SIZE = 200;

export function createAuditService(deps: { auditRepo: AuditRepo; clock: Clock }) {
  const { auditRepo, clock } = deps;

  return {
    /** Append one entry. Pass `tx` to make it part of the caller's transaction. */
    async record(entry: AuditEntry, tx?: unknown) {
      return auditRepo.insert(
        {
          actorUserId: entry.actor.id,
          actorRole: entry.actor.role,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId,
          details: redact(entry.details),
          createdAt: clock.now(),
        },
        tx,
      );
    },

    async query(q: AuditQuery) {
      const page = Math.max(1, Math.floor(q.page ?? 1));
      const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(q.pageSize ?? 50)));
      return auditRepo.find({ ...q, page, pageSize });
    },

    async anonymiseOlderThan(cutoff: Date) {
      return auditRepo.anonymiseOlderThan(cutoff);
    },
  };
}

export type AuditService = ReturnType<typeof createAuditService>;
