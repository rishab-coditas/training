import { SYSTEM_ACTOR } from '../../../lib/types';
import type { AuditRecorder } from '../../audit/audit.types';
import type { JobResult } from '../jobs.types';

export function createRetentionJob(deps: {
  repo: {
    anonymiseVisitsBefore(cutoff: Date): Promise<number>;
    anonymiseCandidatesBefore(cutoff: Date): Promise<number>;
  };
  audit: AuditRecorder & { anonymiseOlderThan(cutoff: Date): Promise<number> };
  settings: { getAll(): Promise<{ retentionDays: number }> };
}) {
  return async (now: Date): Promise<JobResult> => {
    const { retentionDays } = await deps.settings.getAll();
    const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
    const visits = await deps.repo.anonymiseVisitsBefore(cutoff);
    const candidates = await deps.repo.anonymiseCandidatesBefore(cutoff);
    const auditRows = await deps.audit.anonymiseOlderThan(cutoff);
    const counts = { visits, candidates, auditRows };
    await deps.audit.record({
      actor: SYSTEM_ACTOR,
      action: 'RETENTION_PURGED',
      entityType: 'Retention',
      entityId: null,
      details: counts,
    });
    return { job: 'retention-purge', ok: true, counts };
  };
}
