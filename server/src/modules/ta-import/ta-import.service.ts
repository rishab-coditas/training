import { inTx, type Actor, type TxLike } from '../../lib/types';
import type { AuditRecorder } from '../audit/audit.types';
import type { Notifier } from '../notifications/notifications.types';
import { validateRows, type ValidateOptions } from './ta-import.validator';
import type {
  ImportSourceKind,
  NormalizedCandidate,
  NormalizedRound,
  RawRow,
  RowError,
  RowWarning,
} from './ta-import.types';

export interface ExistingCandidate {
  id?: string;
  externalId: string;
  status: string;
  fullName?: string;
  phone?: string;
  email?: string | null;
  rounds?: (NormalizedRound & { result?: string })[];
}

export interface ImportCandidatesRepo {
  findByExternalIds(ids: string[], tx?: unknown): Promise<ExistingCandidate[]>;
  create(c: NormalizedCandidate & { sourceBatchId: string }, tx?: unknown): Promise<unknown>;
  update(id: string, c: NormalizedCandidate & { sourceBatchId: string }, tx?: unknown): Promise<unknown>;
}

export interface BatchesRepo {
  create(
    b: {
      source: ImportSourceKind;
      fileName: string | null;
      rowCount: number;
      errorCount: number;
      status: 'COMPLETED' | 'PARTIAL' | 'FAILED';
      errors: RowError[];
      warnings: RowWarning[];
      createdBy: string | null;
    },
    tx?: unknown,
  ): Promise<{ id: string }>;
  complete(id: string, summary: Record<string, unknown>, tx?: unknown): Promise<unknown>;
}

export interface ImportResult {
  batchId: string;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  skippedCandidates: { externalId: string; reason: string }[];
  errors: RowError[];
  warnings: RowWarning[];
}

const sameTime = (a: Date | undefined, b: Date) => !!a && new Date(a).getTime() === b.getTime();

/** True when the import would change something for an existing candidate. */
function differs(existing: ExistingCandidate, next: NormalizedCandidate): boolean {
  if (existing.fullName !== next.fullName || existing.phone !== next.phone || (existing.email ?? '') !== next.email) {
    return true;
  }
  const old = existing.rounds ?? [];
  if (old.filter((r) => r.result !== 'CANCELLED').length !== next.rounds.length) return true;
  return next.rounds.some((r) => {
    const o = old.find((x) => x.roundType === r.roundType);
    return (
      !o ||
      !sameTime(o.scheduledStart, r.scheduledStart) ||
      !sameTime(o.scheduledEnd, r.scheduledEnd) ||
      (o.panel ?? null) !== r.panel
    );
  });
}

export function createImportService(deps: {
  candidatesRepo: ImportCandidatesRepo;
  batchesRepo: BatchesRepo;
  audit: AuditRecorder;
  notifications: Pick<Notifier, 'notify'>;
  settings: { getAll(): Promise<ValidateOptions> };
  tx: TxLike;
}) {
  const { candidatesRepo, batchesRepo, audit, notifications } = deps;

  async function importSchedule(
    input: { rows: RawRow[]; source: ImportSourceKind; fileName?: string | null },
    actor: Actor,
  ): Promise<ImportResult> {
    const { timezone, officeHours } = await deps.settings.getAll();
    const { candidates, errors, warnings } = validateRows(input.rows, { timezone, officeHours });
    const status = errors.length === 0 ? 'COMPLETED' : candidates.length > 0 ? 'PARTIAL' : 'FAILED';

    const result = await inTx(deps.tx, async (tx: unknown) => {
      const batch = await batchesRepo.create(
        {
          source: input.source,
          fileName: input.fileName ?? null,
          rowCount: input.rows.length,
          errorCount: errors.length,
          status,
          errors,
          warnings,
          createdBy: actor.id,
        },
        tx,
      );
      const existing = new Map(
        (
          await candidatesRepo.findByExternalIds(
            candidates.map((c) => c.externalId),
            tx,
          )
        ).map((c) => [c.externalId, c]),
      );

      const r: ImportResult = {
        batchId: batch.id,
        created: 0,
        updated: 0,
        unchanged: 0,
        skipped: 0,
        skippedCandidates: [],
        errors,
        warnings,
      };
      for (const c of candidates) {
        const old = existing.get(c.externalId);
        const data = { ...c, sourceBatchId: batch.id };
        if (!old) {
          await candidatesRepo.create(data, tx);
          r.created++;
        } else if (old.status !== 'SCHEDULED') {
          r.skipped++;
          r.skippedCandidates.push({ externalId: c.externalId, reason: `Candidate is ${old.status.toLowerCase()}` });
        } else if (differs(old, c)) {
          await candidatesRepo.update(old.id ?? c.externalId, data, tx);
          r.updated++;
        } else {
          r.unchanged++;
        }
      }
      await batchesRepo.complete(
        batch.id,
        { created: r.created, updated: r.updated, unchanged: r.unchanged, skipped: r.skipped },
        tx,
      );
      return r;
    });

    await audit.record({
      actor,
      action: 'IMPORT_COMPLETED',
      entityType: 'ImportBatch',
      entityId: result.batchId,
      details: {
        source: input.source,
        rows: input.rows.length,
        created: result.created,
        updated: result.updated,
        unchanged: result.unchanged,
        skipped: result.skipped,
        errors: errors.length,
        warnings: warnings.length,
      },
    });

    if (errors.length > 0) {
      const notImported = new Set(errors.map((e) => e.row)).size;
      await notifications.notify({
        type: 'IMPORT_FAILED',
        audienceRoles: ['TA'],
        entityKey: `import:${result.batchId}`,
        payload: { batchId: result.batchId, errorCount: errors.length, rowsWithErrors: notImported },
      });
    }
    return result;
  }

  return { importSchedule };
}

export type ImportService = ReturnType<typeof createImportService>;
