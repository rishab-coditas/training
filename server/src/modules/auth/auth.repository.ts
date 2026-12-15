import type { PrismaClient } from '../../generated/prisma/client';
import type { UsersRepo } from './auth.service';

export function createUsersRepository(prisma: PrismaClient): Required<UsersRepo> {
  return {
    findByEmail: (email) => prisma.user.findUnique({ where: { email } }),
    findById: (id) => prisma.user.findUnique({ where: { id } }),
    async recordFailedLogin(id, failedLogins, lockedUntil) {
      await prisma.user.update({ where: { id }, data: { failedLogins, lockedUntil } });
    },
    async resetFailedLogins(id) {
      await prisma.user.update({ where: { id }, data: { failedLogins: 0, lockedUntil: null } });
    },
    create: (u) => prisma.user.create({ data: u }),
    update: (id, patch) => prisma.user.update({ where: { id }, data: patch }),
    list: () => prisma.user.findMany({ orderBy: { name: 'asc' } }),
    count: () => prisma.user.count(),
  };
}
