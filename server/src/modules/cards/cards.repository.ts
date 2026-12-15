import type { PrismaClient } from '../../generated/prisma/client';
import type { Tx } from '../../lib/types';
import type { AssignmentRow } from './cards.types';
import type { AssignmentsRepo, CardsRepo } from './cards.service';

type Db = PrismaClient | Tx;

const withCode = (a: { card?: { code: string } } & Omit<AssignmentRow, 'cardCode'>): AssignmentRow => ({
  id: a.id,
  cardId: a.cardId,
  cardCode: a.card?.code,
  visitId: a.visitId,
  issuedAt: a.issuedAt,
  issuedBy: a.issuedBy,
  dueBackAt: a.dueBackAt,
  closed: a.closed,
  returnedAt: a.returnedAt,
  lost: a.lost,
});

export function createCardsRepository(prisma: PrismaClient): CardsRepo & {
  listWithHolders(): Promise<unknown[]>;
} {
  const db = (tx?: unknown) => (tx as Db | undefined) ?? prisma;
  return {
    findByCode: (code, tx) => db(tx).card.findUnique({ where: { code } }),
    create: (c) => prisma.card.create({ data: c }),
    async setStatus(code, status, tx) {
      await db(tx).card.update({ where: { code }, data: { status } });
    },
    async counts() {
      const groups = await prisma.card.groupBy({ by: ['status'], _count: { _all: true } });
      const n = (s: string) => groups.find((g) => g.status === s)?._count._all ?? 0;
      return { available: n('AVAILABLE'), issued: n('ISSUED'), lost: n('LOST'), retired: n('RETIRED') };
    },
    async listWithHolders() {
      const cards = await prisma.card.findMany({
        orderBy: { code: 'asc' },
        include: {
          assignments: {
            where: { closed: false },
            include: { visit: { select: { id: true, fullName: true, visitorType: true } } },
          },
        },
      });
      return cards.map((c) => {
        const open = c.assignments[0];
        return {
          code: c.code,
          label: c.label,
          status: c.status,
          holder: open
            ? {
                name: open.visit.fullName,
                visitorType: open.visit.visitorType,
                since: open.issuedAt,
                dueBackAt: open.dueBackAt,
              }
            : null,
        };
      });
    },
  };
}

export function createAssignmentsRepository(prisma: PrismaClient): AssignmentsRepo {
  const db = (tx?: unknown) => (tx as Db | undefined) ?? prisma;
  return {
    async findOpenByCard(cardId, tx) {
      const a = await db(tx).cardAssignment.findFirst({ where: { cardId, closed: false }, include: { card: true } });
      return a ? withCode(a) : null;
    },
    async findOpenByVisit(visitId, tx) {
      const a = await db(tx).cardAssignment.findFirst({ where: { visitId, closed: false }, include: { card: true } });
      return a ? withCode(a) : null;
    },
    async open(a, tx) {
      const { cardCode: _cardCode, ...data } = a;
      return withCode(await db(tx).cardAssignment.create({ data, include: { card: true } }));
    },
    async close(id, patch, tx) {
      return db(tx).cardAssignment.update({ where: { id }, data: { closed: true, ...patch } });
    },
    async findOverdue(now) {
      const rows = await prisma.cardAssignment.findMany({
        where: { closed: false, dueBackAt: { lt: now } },
        include: { card: true },
        orderBy: { dueBackAt: 'asc' },
      });
      return rows.map(withCode);
    },
    countOpen: () => prisma.cardAssignment.count({ where: { closed: false } }),
    async updateDueBackForVisit(visitId, at, tx) {
      await db(tx).cardAssignment.updateMany({ where: { visitId, closed: false }, data: { dueBackAt: at } });
    },
  };
}
