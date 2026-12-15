import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { NotificationRow } from './notifications.types';
import type { NotificationsRepo } from './notifications.service';

const toRow = (n: {
  id: string;
  type: string;
  audienceRoles: string[];
  entityKey: string;
  payload: unknown;
  createdAt: Date;
  acknowledgedBy: string | null;
  acknowledgedAt: Date | null;
}) => n as unknown as NotificationRow;

export function createNotificationsRepository(prisma: PrismaClient): NotificationsRepo {
  return {
    async insert(n) {
      return toRow(
        await prisma.notification.create({
          data: {
            type: n.type,
            audienceRoles: [...n.audienceRoles],
            entityKey: n.entityKey,
            payload: n.payload as Prisma.InputJsonValue,
            createdAt: n.createdAt,
          },
        }),
      );
    },
    async findRecentOpen(type, entityKey, since) {
      const n = await prisma.notification.findFirst({
        where: { type, entityKey, acknowledgedAt: null, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
      });
      return n ? toRow(n) : null;
    },
    async findById(id) {
      const n = await prisma.notification.findUnique({ where: { id } });
      return n ? toRow(n) : null;
    },
    async acknowledge(id, by, at) {
      return toRow(
        await prisma.notification.update({ where: { id }, data: { acknowledgedBy: by, acknowledgedAt: at } }),
      );
    },
    async listOpenForRole(role) {
      const rows = await prisma.notification.findMany({
        where: { acknowledgedAt: null, ...(role === 'ADMIN' ? {} : { audienceRoles: { has: role } }) },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      return rows.map(toRow);
    },
  };
}
