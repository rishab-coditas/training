import { Router } from 'express';
import { z } from 'zod';
import { actorOf, parse, type Guard } from '../../lib/http';
import type { CardsService } from './cards.service';

// Issuing and returning go through /api/visits (issue-card, check-out), so every card
// movement passes the allocation decision and closes the visit. This router manages inventory.
export function createCardsRouter(deps: { cards: CardsService; listWithHolders(): Promise<unknown[]>; guard: Guard }) {
  const { cards, guard } = deps;
  const r = Router();
  const code = (v: unknown) => String(v);

  r.get('/', guard('RECEPTION'), async (_req, res) => {
    const [list, counts] = await Promise.all([deps.listWithHolders(), cards.getInventory()]);
    res.json({ cards: list, counts });
  });

  r.post('/', guard('ADMIN'), async (req, res) => {
    const body = parse(
      z.object({ code: z.string().trim().min(1).max(32), label: z.string().max(64).optional() }),
      req.body,
    );
    res.status(201).json({ card: await cards.registerCard(body, actorOf(req)) });
  });

  r.post('/:code/lost', guard('RECEPTION'), async (req, res) => {
    res.json(await cards.markLost(code(req.params.code), actorOf(req)));
  });

  r.post('/:code/found', guard('ADMIN'), async (req, res) => {
    await cards.markFound(code(req.params.code), actorOf(req));
    res.status(204).end();
  });

  r.post('/:code/retire', guard('ADMIN'), async (req, res) => {
    await cards.retireCard(code(req.params.code), actorOf(req));
    res.status(204).end();
  });

  return r;
}
