import type { PrismaClient } from '../../generated/prisma/client';
import type { Tx } from '../../lib/types';
import { CardNotAvailableError, CardNotFoundError } from '../cards/cards.types';
import type { VisitsRepo } from './visitors.service';
import type { VisitRow } from './visitors.types';

type Db = PrismaClient | Tx;
const FOREVER = new Date('9999-12-31T00:00:00Z');
const TIER = { CANDIDATE: 1, VENDOR: 3, OTHER: 3 } as const;

const asRow = (v: unknown) => v as VisitRow;

export function createVisitsRepository(prisma: PrismaClient): VisitsRepo {
  const db = (tx?: unknown) => (tx as Db | undefined) ?? prisma;
  return {
    async create(v, tx) {
      const { leftWithoutResult: _l, backfilled: _b, ...data } = v;
      return asRow(await db(tx).visit.create({ data }));
    },
    async findById(id) {
      return asRow(await prisma.visit.findUnique({ where: { id } }));
    },
    async update(id, patch, tx) {
      const { id: _id, ...data } = patch;
      return db(tx).visit.update({ where: { id }, data });
    },
    async findOpenForCandidateToday(candidateId) {
      return asRow(await prisma.visit.findFirst({ where: { candidateId, status: { in: ['WAITING', 'CHECKED_IN'] } } }));
    },
    async listWaiting() {
      return (await prisma.visit.findMany({ where: { status: 'WAITING' }, orderBy: { arrivedAt: 'asc' } })).map(asRow);
    },
    async listInside() {
      const rows = await prisma.visit.findMany({
        where: { status: 'CHECKED_IN' },
        orderBy: { checkedInAt: 'asc' },
        include: { assignments: { where: { closed: false }, include: { card: { select: { code: true } } } } },
      });
      return rows.map(({ assignments, ...v }) => asRow({ ...v, cardCode: assignments[0]?.card.code ?? null }));
    },

    /** Rows (1-based) whose card was held by someone else in an overlapping time range. */
    async findCardConflicts(entries) {
      const conflicts: { row: number; cardCode: string }[] = [];
      const ranges = entries.map((e) => ({ code: e.cardCode, from: e.checkedInAt, to: e.checkedOutAt ?? FOREVER }));
      for (const [i, r] of ranges.entries()) {
        const inBatch = ranges.some((o, j) => j < i && o.code === r.code && o.from < r.to && r.from < o.to);
        const inDb = await prisma.cardAssignment.count({
          where: {
            card: { code: r.code },
            issuedAt: { lt: r.to },
            OR: [{ closed: false }, { returnedAt: { gt: r.from } }],
          },
        });
        if (inBatch || inDb > 0) conflicts.push({ row: i + 1, cardCode: r.code });
      }
      return conflicts;
    },

    async createBackfilled(entries, createdBy, tx) {
      const d = db(tx);
      for (const e of entries) {
        const card = await d.card.findUnique({ where: { code: e.cardCode } });
        if (!card) throw new CardNotFoundError(e.cardCode);
        const open = !e.checkedOutAt;
        if (open && card.status !== 'AVAILABLE') throw new CardNotAvailableError(e.cardCode, card.status);
        const visit = await d.visit.create({
          data: {
            visitorType: e.visitorType,
            fullName: e.fullName,
            phone: e.phone ?? null,
            channel: 'RECEPTION',
            priorityTier: TIER[e.visitorType],
            status: open ? 'CHECKED_IN' : 'CHECKED_OUT',
            arrivedAt: e.checkedInAt,
            checkedInAt: e.checkedInAt,
            checkedOutAt: e.checkedOutAt ?? null,
            expectedExitAt: e.checkedOutAt ?? new Date(e.checkedInAt.getTime() + 60 * 60_000),
            backfilled: true,
            createdBy,
          },
        });
        await d.cardAssignment.create({
          data: {
            cardId: card.id,
            visitId: visit.id,
            issuedAt: e.checkedInAt,
            issuedBy: createdBy ?? 'SYSTEM',
            dueBackAt: e.checkedOutAt ?? new Date(e.checkedInAt.getTime() + 60 * 60_000),
            closed: !open,
            returnedAt: e.checkedOutAt ?? null,
            returnedTo: open ? null : createdBy,
          },
        });
        if (open) await d.card.update({ where: { id: card.id }, data: { status: 'ISSUED' } });
      }
    },
  };
}
