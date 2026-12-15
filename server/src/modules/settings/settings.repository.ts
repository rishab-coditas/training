import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { SettingsRepo } from './settings.service';

export function createSettingsRepository(prisma: PrismaClient): SettingsRepo {
  return {
    async readAll() {
      const rows = await prisma.setting.findMany();
      return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    },
    async upsertMany(entries) {
      await prisma.$transaction(
        Object.entries(entries).map(([key, value]) =>
          prisma.setting.upsert({
            where: { key },
            update: { value: value as Prisma.InputJsonValue, updatedBy: null },
            create: { key, value: value as Prisma.InputJsonValue, updatedBy: null },
          }),
        ),
      );
    },
  };
}
