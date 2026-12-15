import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { createTestStack } from '../../../test-db/harness';

// cards R2 (and task C8): two receptionists scanning the same card at the same moment.
// Only the database's partial unique index can settle this, so it needs a real Postgres.

const stack = await createTestStack('2026-12-15T05:00:00Z');
const reception = { id: null, role: 'RECEPTION' } as const;

async function waitingVisit(name: string) {
  return stack.prisma.visit.create({
    data: {
      visitorType: 'VENDOR',
      fullName: name,
      channel: 'RECEPTION',
      priorityTier: 3,
      verificationMethod: 'NONE',
      status: 'WAITING',
      arrivedAt: stack.clock.now(),
    },
  });
}

beforeAll(() => stack.reset());
beforeEach(() => stack.reset());
afterAll(() => stack.prisma.$disconnect());

describe('cards R2: concurrent issue of one card (database)', () => {
  it('one scan wins, the other gets CardNotAvailableError, and only one assignment is open', async () => {
    await stack.container.cards.registerCard({ code: 'C-01', label: 'Card 1' }, reception);
    const [a, b] = await Promise.all([waitingVisit('Courier A'), waitingVisit('Courier B')]);
    const dueBackAt = new Date('2026-12-15T06:00:00Z');

    const results = await Promise.allSettled([
      stack.container.cards.issueCard({ cardCode: 'C-01', visitId: a.id, dueBackAt }, reception),
      stack.container.cards.issueCard({ cardCode: 'C-01', visitId: b.id, dueBackAt }, reception),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.name).toBe('CardNotAvailableError');

    expect(await stack.prisma.cardAssignment.count({ where: { returnedAt: null } })).toBe(1);
    expect(await stack.container.cards.countInUse()).toBe(1);
  });

  it('one visit cannot hold two cards, even when both scans race', async () => {
    await stack.container.cards.registerCard({ code: 'C-01', label: 'Card 1' }, reception);
    await stack.container.cards.registerCard({ code: 'C-02', label: 'Card 2' }, reception);
    const v = await waitingVisit('Courier');
    const dueBackAt = new Date('2026-12-15T06:00:00Z');

    const results = await Promise.allSettled([
      stack.container.cards.issueCard({ cardCode: 'C-01', visitId: v.id, dueBackAt }, reception),
      stack.container.cards.issueCard({ cardCode: 'C-02', visitId: v.id, dueBackAt }, reception),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await stack.container.cards.countInUse()).toBe(1);
  });
});
