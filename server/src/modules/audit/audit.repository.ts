import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { Tx } from '../../lib/types';
import type { AuditRepo } from './audit.service';

export function createAuditRepository(prisma: PrismaClient): AuditRepo {
  return {
    async insert(row, tx) {
      const db = (tx as Tx | undefined) ?? prisma;
      return db.auditLog.create({ data: { ...row, details: row.details as Prisma.InputJsonValue } });
    },

    async find(q) {
      const where: Prisma.AuditLogWhereInput = {
        ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
        ...(q.actorId ? { actorUserId: q.actorId } : {}),
        ...(q.action ? { action: q.action } : {}),
        ...(q.entityType ? { entityType: q.entityType } : {}),
        ...(q.entityId ? { entityId: q.entityId } : {}),
      };
      const [items, total] = await prisma.$transaction([
        prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
        prisma.auditLog.count({ where }),
      ]);
      return { items, total };
    },

    async anonymiseOlderThan(cutoff) {
      const res = await prisma.auditLog.updateMany({
        where: { createdAt: { lt: cutoff } },
        data: { details: { anonymised: true } },
      });
      return res.count;
    },
  };
}
