import type { PrismaClient } from '../../generated/prisma/client';

const ANON = 'Anonymised';

/** Anonymises closed records. Open visits and candidates still in progress are never touched. */
export function createRetentionRepository(prisma: PrismaClient) {
  return {
    async anonymiseVisitsBefore(cutoff: Date) {
      const r = await prisma.visit.updateMany({
        where: { arrivedAt: { lt: cutoff }, status: { in: ['CHECKED_OUT', 'DENIED'] }, NOT: { fullName: ANON } },
        data: { fullName: ANON, phone: null, company: null, hostName: null },
      });
      return r.count;
    },
    async anonymiseCandidatesBefore(cutoff: Date) {
      const r = await prisma.candidate.updateMany({
        where: {
          interviewDate: { lt: cutoff },
          status: { notIn: ['CHECKED_IN', 'WALK_IN_PENDING'] },
          NOT: { fullName: ANON },
        },
        // phone is required in the schema, so it is blanked rather than nulled.
        data: { fullName: ANON, phone: '', email: null },
      });
      return r.count;
    },
  };
}
