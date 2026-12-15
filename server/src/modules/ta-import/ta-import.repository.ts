import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { Tx } from '../../lib/types';
import { dateOnly } from '../../lib/time';
import type { BatchesRepo, ImportCandidatesRepo } from './ta-import.service';

type Db = PrismaClient | Tx;

export function createImportCandidatesRepository(prisma: PrismaClient): ImportCandidatesRepo {
  const db = (tx?: unknown) => (tx as Db | undefined) ?? prisma;
  return {
    async findByExternalIds(ids, tx) {
      if (ids.length === 0) return [];
      return db(tx).candidate.findMany({ where: { externalId: { in: ids } }, include: { rounds: true } });
    },

    async create(c, tx) {
      return db(tx).candidate.create({
        data: {
          externalId: c.externalId,
          fullName: c.fullName,
          phone: c.phone,
          email: c.email,
          interviewDate: dateOnly(c.interviewDate),
          sourceBatchId: c.sourceBatchId,
          rounds: { create: c.rounds },
        },
      });
    },

    /** Updates details and only the rounds that are still PENDING. Decided rounds are never touched. */
    async update(id, c, tx) {
      const d = db(tx);
      await d.candidate.update({
        where: { id },
        data: {
          fullName: c.fullName,
          phone: c.phone,
          email: c.email,
          interviewDate: dateOnly(c.interviewDate),
          sourceBatchId: c.sourceBatchId,
        },
      });
      const existing = await d.interviewRound.findMany({ where: { candidateId: id } });
      for (const r of c.rounds) {
        const old = existing.find((x) => x.roundType === r.roundType);
        if (!old) await d.interviewRound.create({ data: { ...r, candidateId: id } });
        else if (old.result === 'PENDING') await d.interviewRound.update({ where: { id: old.id }, data: r });
      }
      const keep = new Set(c.rounds.map((r) => r.roundType));
      await d.interviewRound.deleteMany({
        where: { candidateId: id, result: 'PENDING', roundType: { notIn: [...keep] } },
      });
    },
  };
}

export function createBatchesRepository(prisma: PrismaClient): BatchesRepo & {
  list(): Promise<unknown[]>;
  findById(id: string): Promise<unknown>;
} {
  const db = (tx?: unknown) => (tx as Db | undefined) ?? prisma;
  return {
    create: (b, tx) =>
      db(tx).importBatch.create({
        data: {
          ...b,
          errors: b.errors as unknown as Prisma.InputJsonValue,
          warnings: b.warnings as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
      }),
    complete: async () => undefined, // counts are returned to the caller and kept in the audit entry
    list: () =>
      prisma.importBatch.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          source: true,
          fileName: true,
          rowCount: true,
          errorCount: true,
          status: true,
          createdAt: true,
        },
      }),
    async findById(id) {
      const batch = await prisma.importBatch.findUnique({ where: { id } });
      if (!batch) return null;
      // The counts live in the batch's IMPORT_COMPLETED audit entry.
      const entry = await prisma.auditLog.findFirst({
        where: { action: 'IMPORT_COMPLETED', entityType: 'ImportBatch', entityId: id },
        select: { details: true },
      });
      const d = (entry?.details ?? {}) as Record<string, unknown>;
      const n = (k: string) => (typeof d[k] === 'number' ? (d[k] as number) : 0);
      return {
        ...batch,
        batchId: batch.id,
        created: n('created'),
        updated: n('updated'),
        unchanged: n('unchanged'),
        skipped: n('skipped'),
      };
    },
  };
}
