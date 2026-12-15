import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createCardsService } from '../cards.service';
import {
  CardNotFoundError,
  CardNotAvailableError,
  CardNotIssuedError,
  VisitAlreadyHasCardError,
  DuplicateCardError,
} from '../cards.types';

const NOW = new Date('2026-12-15T10:00:00Z');
const reception = { id: 'r1', role: 'RECEPTION' as const };
const admin = { id: 'a1', role: 'ADMIN' as const };

function makeDeps() {
  const cards = new Map<string, any>();
  const assignments: any[] = [];
  const cardsRepo = {
    findByCode: vi.fn(async (code: string) => cards.get(code) ?? null),
    create: vi.fn(async (c: any) => {
      if (cards.has(c.code)) throw Object.assign(new Error('unique'), { code: 'P2002' });
      const card = { id: `id-${c.code}`, status: 'AVAILABLE', ...c };
      cards.set(c.code, card);
      return card;
    }),
    setStatus: vi.fn(async (code: string, status: string) => {
      cards.get(code).status = status;
    }),
    counts: vi.fn(async () => {
      const all = [...cards.values()];
      const by = (s: string) => all.filter((c) => c.status === s).length;
      return { available: by('AVAILABLE'), issued: by('ISSUED'), lost: by('LOST'), retired: by('RETIRED') };
    }),
  };
  const assignmentsRepo = {
    findOpenByCard: vi.fn(async (cardId: string) => assignments.find((a) => a.cardId === cardId && !a.closed) ?? null),
    findOpenByVisit: vi.fn(
      async (visitId: string) => assignments.find((a) => a.visitId === visitId && !a.closed) ?? null,
    ),
    open: vi.fn(async (a: any) => {
      const row = { id: `as${assignments.length + 1}`, closed: false, ...a };
      assignments.push(row);
      return row;
    }),
    close: vi.fn(async (id: string, patch: any) =>
      Object.assign(
        assignments.find((a) => a.id === id),
        { closed: true, ...patch },
      ),
    ),
    findOverdue: vi.fn(async (now: Date) => assignments.filter((a) => !a.closed && a.dueBackAt < now)),
    countOpen: vi.fn(async () => assignments.filter((a) => !a.closed).length),
    updateDueBackForVisit: vi.fn(async (visitId: string, at: Date) => {
      const a = assignments.find((x) => x.visitId === visitId && !x.closed);
      if (a) a.dueBackAt = at;
    }),
  };
  const audit = { record: vi.fn(async () => undefined) };
  const notifications = { publishLive: vi.fn() };
  const tx = { run: vi.fn(async (fn: (t: unknown) => unknown) => fn({ tx: true })) };
  const service = createCardsService({
    cardsRepo,
    assignmentsRepo,
    audit,
    notifications,
    tx,
    clock: { now: () => NOW },
  });
  return { service, cards, assignments, cardsRepo, assignmentsRepo, audit, notifications, tx };
}

const due = (min: number) => new Date(NOW.getTime() + min * 60_000);

describe('R1 registerCard', () => {
  it('creates an AVAILABLE card and audits it', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: 'Card 1' }, admin);
    expect(d.cards.get('C-01').status).toBe('AVAILABLE');
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'CARD_REGISTERED' }), undefined);
  });

  it('rejects a duplicate code', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: 'x' }, admin);
    await expect(d.service.registerCard({ code: 'C-01', label: 'y' }, admin)).rejects.toBeInstanceOf(
      DuplicateCardError,
    );
  });
});

describe('R2 issueCard', () => {
  let d: ReturnType<typeof makeDeps>;
  beforeEach(async () => {
    d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.registerCard({ code: 'C-02', label: '2' }, admin);
    d.audit.record.mockClear();
  });

  it('binds the card to the visit inside one transaction and audits it', async () => {
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    expect(d.cards.get('C-01').status).toBe('ISSUED');
    expect(d.assignments[0]).toMatchObject({ visitId: 'v1', issuedBy: 'r1', issuedAt: NOW });
    expect(d.tx.run).toHaveBeenCalled();
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'CARD_ISSUED' }), { tx: true });
    expect(d.notifications.publishLive).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'POOL_STATE_CHANGED' }),
      expect.anything(),
    );
  });

  it('normalises scanner input (trim and upper-case)', async () => {
    await d.service.issueCard({ cardCode: '  c-01\n', visitId: 'v1', dueBackAt: due(30) }, reception);
    expect(d.cards.get('C-01').status).toBe('ISSUED');
  });

  it('rejects an unknown card', async () => {
    await expect(
      d.service.issueCard({ cardCode: 'NOPE', visitId: 'v1', dueBackAt: due(30) }, reception),
    ).rejects.toBeInstanceOf(CardNotFoundError);
  });

  it('rejects a card that is already issued', async () => {
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    await expect(
      d.service.issueCard({ cardCode: 'C-01', visitId: 'v2', dueBackAt: due(30) }, reception),
    ).rejects.toBeInstanceOf(CardNotAvailableError);
  });

  it('rejects a second card for the same visit', async () => {
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    await expect(
      d.service.issueCard({ cardCode: 'C-02', visitId: 'v1', dueBackAt: due(30) }, reception),
    ).rejects.toBeInstanceOf(VisitAlreadyHasCardError);
  });

  it('maps a unique-index race to CardNotAvailableError', async () => {
    d.assignmentsRepo.open.mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
    await expect(
      d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception),
    ).rejects.toBeInstanceOf(CardNotAvailableError);
  });
});

describe('R3 returnCard', () => {
  it('closes the assignment, frees the card and reports 0 overdue when on time', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    const r = await d.service.returnCard({ cardCode: 'C-01' }, reception);
    expect(r).toEqual({ visitId: 'v1', assignmentId: 'as1', overdueMinutes: 0 });
    expect(d.cards.get('C-01').status).toBe('AVAILABLE');
    expect(d.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CARD_RETURNED' }),
      expect.anything(),
    );
  });

  it('reports minutes overdue', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(-12) }, reception);
    expect((await d.service.returnCard({ cardCode: 'C-01' }, reception)).overdueMinutes).toBe(12);
  });

  it('rejects returning a card that is not issued', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await expect(d.service.returnCard({ cardCode: 'C-01' }, reception)).rejects.toBeInstanceOf(CardNotIssuedError);
  });
});

describe('lost, found, retire', () => {
  it('marking an issued card lost closes the assignment as lost (R4)', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    await d.service.markLost('C-01', reception);
    expect(d.cards.get('C-01').status).toBe('LOST');
    expect(d.assignments[0]).toMatchObject({ closed: true, lost: true, returnedAt: null });
  });

  it('found is ADMIN only (R5)', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.markLost('C-01', admin);
    await expect(d.service.markFound('C-01', reception)).rejects.toThrow(/forbidden/i);
    await d.service.markFound('C-01', admin);
    expect(d.cards.get('C-01').status).toBe('AVAILABLE');
  });

  it('cannot retire an issued card (R6)', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    await expect(d.service.retireCard('C-01', admin)).rejects.toBeInstanceOf(CardNotAvailableError);
  });
});

describe('inventory and overdue', () => {
  it('counts lost cards in total but not in countActive (R7/R8)', async () => {
    const d = makeDeps();
    for (const c of ['C-01', 'C-02', 'C-03', 'C-04']) await d.service.registerCard({ code: c, label: c }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    await d.service.markLost('C-02', admin);
    await d.service.retireCard('C-03', admin);
    expect(await d.service.getInventory()).toEqual({ total: 3, available: 1, issued: 1, lost: 1, retired: 1 });
    expect(await d.service.countActive()).toBe(2);
  });

  it('countInUse counts open assignments (R10)', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.registerCard({ code: 'C-02', label: '2' }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(30) }, reception);
    expect(await d.service.countInUse()).toBe(1);
  });

  it('setDueBack brings a card due earlier, so it turns overdue on time (R11)', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(420) }, reception);
    await d.service.setDueBack('v1', due(-5));
    expect(await d.service.findOverdue(NOW)).toEqual([
      expect.objectContaining({ cardCode: 'C-01', overdueMinutes: 5 }),
    ]);
  });

  it('setDueBack does nothing for a visit without a card (R11)', async () => {
    const d = makeDeps();
    await expect(d.service.setDueBack('nope', due(5))).resolves.toBeUndefined();
  });

  it('findOverdue returns cards past their due time with minutes overdue (R9)', async () => {
    const d = makeDeps();
    await d.service.registerCard({ code: 'C-01', label: '1' }, admin);
    await d.service.registerCard({ code: 'C-02', label: '2' }, admin);
    await d.service.issueCard({ cardCode: 'C-01', visitId: 'v1', dueBackAt: due(-20) }, reception);
    await d.service.issueCard({ cardCode: 'C-02', visitId: 'v2', dueBackAt: due(20) }, reception);
    const overdue = await d.service.findOverdue(NOW);
    expect(overdue).toEqual([expect.objectContaining({ cardCode: 'C-01', visitId: 'v1', overdueMinutes: 20 })]);
  });
});
