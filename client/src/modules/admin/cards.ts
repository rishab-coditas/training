import type { CardCounts, CardRow } from './types';

/**
 * `GET /api/cards` returns "list and inventory"; the envelope is not fixed by the server spec,
 * so accept `{ cards | items, counts | inventory }` and derive counts from the list if absent.
 */
export function readCardsResponse(res: unknown): { cards: CardRow[]; counts: CardCounts } {
  const r = (res ?? {}) as Record<string, unknown>;
  const list = (Array.isArray(res) ? res : (r.cards ?? r.items ?? [])) as CardRow[];
  const cards = list.map((c) => ({ ...c, holder: c.holder ?? null }));
  const given = (r.counts ?? r.inventory) as CardCounts | undefined;
  if (given) return { cards, counts: given };
  const by = (s: string) => cards.filter((c) => c.status === s).length;
  const counts = { available: by('AVAILABLE'), issued: by('ISSUED'), lost: by('LOST'), retired: by('RETIRED') };
  return { cards, counts: { ...counts, total: cards.length - counts.retired } };
}

/** Cards the allocation model plans with: available + issued (lost cards shrink the pool). */
export const activeCards = (counts: CardCounts) => counts.available + counts.issued;
