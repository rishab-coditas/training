import { inTx, type Actor, type Clock, type TxLike } from '../../lib/types';
import { ForbiddenError } from '../../lib/errors';
import { isUniqueViolation } from '../../lib/tx';
import type { AuditRecorder } from '../audit/audit.types';
import type { Notifier } from '../notifications/notifications.types';
import {
  CardNotAvailableError,
  CardNotFoundError,
  CardNotIssuedError,
  DuplicateCardError,
  VisitAlreadyHasCardError,
  normaliseCode,
  type AssignmentRow,
  type CardRow,
  type CardStatus,
  type Inventory,
  type OverdueCard,
} from './cards.types';

export interface CardsRepo {
  findByCode(code: string, tx?: unknown): Promise<CardRow | null>;
  create(c: { code: string; label: string | null }): Promise<CardRow>;
  setStatus(code: string, status: CardStatus, tx?: unknown): Promise<void>;
  counts(): Promise<{ available: number; issued: number; lost: number; retired: number }>;
}

export interface AssignmentsRepo {
  findOpenByCard(cardId: string, tx?: unknown): Promise<AssignmentRow | null>;
  findOpenByVisit(visitId: string, tx?: unknown): Promise<AssignmentRow | null>;
  open(
    a: { cardId: string; cardCode: string; visitId: string; issuedAt: Date; issuedBy: string; dueBackAt: Date },
    tx?: unknown,
  ): Promise<AssignmentRow>;
  close(
    id: string,
    patch: { returnedAt: Date | null; returnedTo?: string | null; lost?: boolean },
    tx?: unknown,
  ): Promise<unknown>;
  findOverdue(now: Date): Promise<AssignmentRow[]>;
  countOpen(): Promise<number>;
  updateDueBackForVisit(visitId: string, at: Date, tx?: unknown): Promise<void>;
}

const minutesBetween = (later: Date, earlier: Date) =>
  Math.max(0, Math.round((later.getTime() - earlier.getTime()) / 60_000));

export function createCardsService(deps: {
  cardsRepo: CardsRepo;
  assignmentsRepo: AssignmentsRepo;
  audit: AuditRecorder;
  notifications: Pick<Notifier, 'publishLive'>;
  tx: TxLike;
  clock: Clock;
}) {
  const { cardsRepo, assignmentsRepo, audit, notifications, clock } = deps;
  const runTx = <T>(fn: (tx: unknown) => Promise<T>) => inTx(deps.tx, fn);

  const poolChanged = () =>
    notifications.publishLive({ type: 'POOL_STATE_CHANGED', data: { at: clock.now() } }, ['RECEPTION', 'ADMIN']);

  async function mustFind(code: string, tx?: unknown): Promise<CardRow> {
    const card = await cardsRepo.findByCode(code, tx);
    if (!card) throw new CardNotFoundError(code);
    return card;
  }

  const requireAdmin = (actor: Actor, what: string) => {
    if (actor.role !== 'ADMIN') throw new ForbiddenError(`Forbidden: only an admin can ${what}`);
  };

  return {
    async registerCard(input: { code: string; label?: string | null }, actor: Actor): Promise<CardRow> {
      const code = normaliseCode(input.code);
      let card: CardRow;
      try {
        card = await cardsRepo.create({ code, label: input.label ?? null });
      } catch (e) {
        if (isUniqueViolation(e)) throw new DuplicateCardError(code);
        throw e;
      }
      await audit.record(
        { actor, action: 'CARD_REGISTERED', entityType: 'Card', entityId: code, details: { label: card.label } },
        undefined,
      );
      return card;
    },

    async issueCard(input: { cardCode: string; visitId: string; dueBackAt: Date }, actor: Actor) {
      const code = normaliseCode(input.cardCode);
      const now = clock.now();
      const assignment = await runTx(async (tx) => {
        const card = await mustFind(code, tx);
        if (card.status !== 'AVAILABLE') throw new CardNotAvailableError(code, card.status);
        if (await assignmentsRepo.findOpenByVisit(input.visitId, tx)) throw new VisitAlreadyHasCardError();
        let a: AssignmentRow;
        try {
          a = await assignmentsRepo.open(
            {
              cardId: card.id,
              cardCode: code,
              visitId: input.visitId,
              issuedAt: now,
              issuedBy: actor.id ?? 'SYSTEM',
              dueBackAt: input.dueBackAt,
            },
            tx,
          );
        } catch (e) {
          if (isUniqueViolation(e)) throw new CardNotAvailableError(code);
          throw e;
        }
        await cardsRepo.setStatus(code, 'ISSUED', tx);
        await audit.record(
          {
            actor,
            action: 'CARD_ISSUED',
            entityType: 'Card',
            entityId: code,
            details: { visitId: input.visitId, dueBackAt: input.dueBackAt.toISOString() },
          },
          tx,
        );
        return a;
      });
      poolChanged();
      return assignment;
    },

    async returnCard(input: { cardCode: string }, actor: Actor) {
      const code = normaliseCode(input.cardCode);
      const now = clock.now();
      const result = await runTx(async (tx) => {
        const card = await mustFind(code, tx);
        const open = card.status === 'ISSUED' ? await assignmentsRepo.findOpenByCard(card.id, tx) : null;
        if (!open) throw new CardNotIssuedError(code);
        await assignmentsRepo.close(open.id, { returnedAt: now, returnedTo: actor.id }, tx);
        await cardsRepo.setStatus(code, 'AVAILABLE', tx);
        const overdueMinutes = now > open.dueBackAt ? minutesBetween(now, open.dueBackAt) : 0;
        await audit.record(
          {
            actor,
            action: 'CARD_RETURNED',
            entityType: 'Card',
            entityId: code,
            details: { visitId: open.visitId, overdueMinutes },
          },
          tx,
        );
        return { visitId: open.visitId, assignmentId: open.id, overdueMinutes };
      });
      poolChanged();
      return result;
    },

    async markLost(cardCode: string, actor: Actor) {
      if (actor.role !== 'ADMIN' && actor.role !== 'RECEPTION') {
        throw new ForbiddenError('Forbidden: only reception or an admin can mark a card lost');
      }
      const code = normaliseCode(cardCode);
      const visitId = await runTx(async (tx) => {
        const card = await mustFind(code, tx);
        if (card.status !== 'ISSUED' && card.status !== 'AVAILABLE') throw new CardNotAvailableError(code, card.status);
        const open = await assignmentsRepo.findOpenByCard(card.id, tx);
        if (open) await assignmentsRepo.close(open.id, { returnedAt: null, lost: true }, tx);
        await cardsRepo.setStatus(code, 'LOST', tx);
        await audit.record(
          {
            actor,
            action: 'CARD_MARKED_LOST',
            entityType: 'Card',
            entityId: code,
            details: { visitId: open?.visitId ?? null },
          },
          tx,
        );
        return open?.visitId ?? null;
      });
      poolChanged();
      return { visitId };
    },

    async markFound(cardCode: string, actor: Actor) {
      requireAdmin(actor, 'mark a card found');
      const code = normaliseCode(cardCode);
      const card = await mustFind(code);
      if (card.status !== 'LOST') throw new CardNotAvailableError(code, card.status);
      await cardsRepo.setStatus(code, 'AVAILABLE');
      await audit.record(
        { actor, action: 'CARD_MARKED_FOUND', entityType: 'Card', entityId: code, details: {} },
        undefined,
      );
      poolChanged();
    },

    async retireCard(cardCode: string, actor: Actor) {
      requireAdmin(actor, 'retire a card');
      const code = normaliseCode(cardCode);
      const card = await mustFind(code);
      if (card.status === 'ISSUED' || card.status === 'RETIRED') throw new CardNotAvailableError(code, card.status);
      await cardsRepo.setStatus(code, 'RETIRED');
      await audit.record({ actor, action: 'CARD_RETIRED', entityType: 'Card', entityId: code, details: {} }, undefined);
      poolChanged();
    },

    async getInventory(): Promise<Inventory> {
      const c = await cardsRepo.counts();
      return { total: c.available + c.issued + c.lost, ...c };
    },

    /** Cards that can be handed out at all (allocation's totalCards). */
    async countActive(): Promise<number> {
      const c = await cardsRepo.counts();
      return c.available + c.issued;
    },

    /** Allocation's inUse. */
    countInUse(): Promise<number> {
      return assignmentsRepo.countOpen();
    },

    async findOverdue(now: Date): Promise<OverdueCard[]> {
      const rows = await assignmentsRepo.findOverdue(now);
      return rows.map((a) => ({
        cardCode: a.cardCode ?? a.cardId,
        visitId: a.visitId,
        assignmentId: a.id,
        dueBackAt: a.dueBackAt,
        overdueMinutes: minutesBetween(now, a.dueBackAt),
      }));
    },

    async setDueBack(visitId: string, at: Date): Promise<void> {
      await assignmentsRepo.updateDueBackForVisit(visitId, at);
    },
  };
}

export type CardsService = ReturnType<typeof createCardsService>;
