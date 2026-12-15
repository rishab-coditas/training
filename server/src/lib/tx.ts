import type { PrismaClient } from '../generated/prisma/client';
import type { TxRunner } from './types';

export function prismaTxRunner(prisma: PrismaClient): TxRunner {
  return { run: (fn) => prisma.$transaction((tx) => fn(tx)) };
}

/** Prisma unique-constraint violation. */
export function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}
