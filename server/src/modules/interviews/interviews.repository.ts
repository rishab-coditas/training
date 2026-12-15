import type { PrismaClient } from '../../generated/prisma/client';
import { dateOnly } from '../../lib/time';
import type { InterviewsRepo } from './interviews.service';

const roundOrder = { orderBy: { scheduledStart: 'asc' as const } };

export function createInterviewsRepository(prisma: PrismaClient): Required<InterviewsRepo> {
  return {
    findCandidate: (id) => prisma.candidate.findUnique({ where: { id } }),

    async findForDate({ externalId, phone, date }) {
      const or = [...(externalId ? [{ externalId }] : []), ...(phone ? [{ phone }] : [])];
      if (or.length === 0) return null;
      // Prefer a candidate who can still check in over an older cancelled record with the same phone.
      const rows = await prisma.candidate.findMany({ where: { interviewDate: dateOnly(date), OR: or } });
      return rows.find((c) => c.status === 'SCHEDULED' || c.status === 'WALK_IN_APPROVED') ?? rows[0] ?? null;
    },

    findByExternalId: (externalId) => prisma.candidate.findUnique({ where: { externalId } }),

    roundsOf: (candidateId) => prisma.interviewRound.findMany({ where: { candidateId }, ...roundOrder }),

    findRound: (id) => prisma.interviewRound.findUnique({ where: { id } }),

    updateRound: (id, patch) => {
      const { id: _id, candidateId: _c, ...data } = patch;
      return prisma.interviewRound.update({ where: { id }, data });
    },

    updateCandidate: (id, patch) => {
      const { id: _id, interviewDate: _d, ...data } = patch;
      return prisma.candidate.update({ where: { id }, data });
    },

    createCandidate: (c) =>
      prisma.candidate.create({
        data: {
          externalId: c.externalId,
          fullName: c.fullName,
          phone: c.phone,
          email: c.email ?? null,
          interviewDate: dateOnly(c.interviewDate),
          status: c.status,
          visitId: c.visitId,
        },
      }),

    createRounds: (candidateId, rounds) =>
      prisma.interviewRound.createMany({
        data: rounds.map((r) => ({
          candidateId,
          roundType: r.roundType,
          scheduledStart: r.scheduledStart,
          scheduledEnd: r.scheduledEnd,
          panel: r.panel ?? null,
        })),
      }),

    countWalkInsOn: (date) =>
      prisma.candidate.count({ where: { externalId: { startsWith: `WALKIN-${date.replace(/-/g, '')}-` } } }),

    findLateScheduled: (cutoff) =>
      prisma.candidate.findMany({
        where: {
          status: 'SCHEDULED',
          // Some round started before the cutoff, so the first one did too.
          rounds: { some: { scheduledStart: { lt: cutoff }, result: { not: 'CANCELLED' } } },
          // Someone waiting at the desk has arrived, however late.
          visits: { none: { status: { in: ['WAITING', 'CHECKED_IN'] } } },
        },
      }),

    listForDay: (date) =>
      prisma.candidate.findMany({
        where: { interviewDate: dateOnly(date) },
        include: { rounds: roundOrder },
        orderBy: { fullName: 'asc' },
      }),
  };
}
