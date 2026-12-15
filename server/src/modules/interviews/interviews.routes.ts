import { Router } from 'express';
import { z } from 'zod';
import { ROUND_TYPES } from '@vr/shared';
import { actorOf, parse, type Guard } from '../../lib/http';
import type { Clock } from '../../lib/types';
import type { InterviewsService } from './interviews.service';

const roundsSchema = z
  .array(
    z.object({
      roundType: z.enum(ROUND_TYPES),
      scheduledStart: z.coerce.date(),
      scheduledEnd: z.coerce.date(),
      panel: z.string().trim().max(80).nullish(),
    }),
  )
  .min(1)
  .max(4);

export function createInterviewsRouter(deps: { interviews: InterviewsService; guard: Guard; clock: Clock }) {
  const { interviews, guard } = deps;
  const r = Router();
  const id = (v: unknown) => String(v);

  r.get('/today', guard('TA', 'INTERVIEWER', 'RECEPTION'), async (req, res) => {
    const list = await interviews.listToday(deps.clock.now());
    // Contact details are for TA only.
    const showContact = req.user!.role === 'TA' || req.user!.role === 'ADMIN';
    res.json({
      candidates: list.map((c) => ({
        id: c.id,
        externalId: c.externalId,
        fullName: c.fullName,
        status: c.status,
        ...(showContact ? { phone: c.phone, email: c.email } : {}),
        rounds: c.rounds,
      })),
    });
  });

  r.post('/rounds/:id/result', guard('TA', 'INTERVIEWER'), async (req, res) => {
    const body = parse(
      z.object({ result: z.enum(['PASS', 'REJECT', 'HOLD']), note: z.string().max(500).optional() }),
      req.body,
    );
    res.json({ round: await interviews.recordRoundResult({ roundId: id(req.params.id), ...body }, actorOf(req)) });
  });

  r.post('/walk-ins', guard('RECEPTION'), async (req, res) => {
    const body = parse(
      z.object({
        fullName: z.string().trim().min(1).max(120),
        phone: z.string().min(6).max(20),
        email: z.email().nullish(),
        position: z.string().max(120).optional(),
        visitId: z.uuid(),
      }),
      req.body,
    );
    res.status(201).json({ candidate: await interviews.requestWalkIn(body, actorOf(req)) });
  });

  r.post('/walk-ins/:id/approve', guard('TA'), async (req, res) => {
    const body = parse(z.object({ rounds: roundsSchema }), req.body);
    await interviews.approveWalkIn({ candidateId: id(req.params.id), rounds: body.rounds }, actorOf(req));
    res.status(204).end();
  });

  r.post('/walk-ins/:id/reject', guard('TA'), async (req, res) => {
    const body = parse(z.object({ reason: z.string().trim().min(1).max(300) }), req.body);
    await interviews.rejectWalkIn({ candidateId: id(req.params.id), reason: body.reason }, actorOf(req));
    res.status(204).end();
  });

  r.post('/candidates/:id/cancel', guard('TA'), async (req, res) => {
    await interviews.cancelCandidate(id(req.params.id), actorOf(req));
    res.status(204).end();
  });

  return r;
}
