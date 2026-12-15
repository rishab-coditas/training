import { Router } from 'express';
import { backfillBody, checkInBody, checkOutBody, issueCardBody, reasonBody, visitPhotoIdBody } from '@vr/shared';
import { actorOf, parse, type Guard } from '../../lib/http';
import type { VisitorsService } from './visitors.service';

export function createVisitorsRouter(deps: { visitors: VisitorsService; guard: Guard }) {
  const { visitors, guard } = deps;
  const r = Router();
  const id = (v: unknown) => String(v);

  r.post('/check-in', guard('KIOSK', 'RECEPTION'), async (req, res) => {
    const body = parse(checkInBody, req.body);
    const channel = req.user!.role === 'KIOSK' ? 'KIOSK' : 'RECEPTION';
    const result = await visitors.checkIn({ ...body, channel }, actorOf(req));
    // The kiosk is a public screen: send back only what the visitor needs to see.
    const { visit } = result;
    res.status(201).json({
      visit: { id: visit.id, fullName: visit.fullName, visitorType: visit.visitorType, status: visit.status },
      decision: result.decision,
      queuePosition: result.queuePosition,
      waitEstimateMinutes: result.waitEstimateMinutes,
    });
  });

  r.post('/:id/issue-card', guard('RECEPTION'), async (req, res) => {
    const body = parse(issueCardBody, req.body);
    res.json(await visitors.issueCardForVisit({ visitId: id(req.params.id), ...body }, actorOf(req)));
  });

  r.post('/check-out', guard('RECEPTION'), async (req, res) => {
    const body = parse(checkOutBody, req.body);
    res.json(await visitors.checkOut(body, actorOf(req)));
  });

  r.post('/:id/photo-id', guard('RECEPTION'), async (req, res) => {
    const body = parse(visitPhotoIdBody, req.body);
    res.json(await visitors.markPhotoIdVerified(id(req.params.id), body, actorOf(req)));
  });

  r.post('/:id/deny', guard('RECEPTION'), async (req, res) => {
    const body = parse(reasonBody, req.body);
    await visitors.deny(id(req.params.id), body.reason, actorOf(req));
    res.status(204).end();
  });

  r.get('/queue', guard('RECEPTION'), async (_req, res) => {
    res.json({ queue: await visitors.listQueue() });
  });

  r.get('/inside', guard('RECEPTION', 'TA'), async (_req, res) => {
    res.json({ inside: await visitors.listInside() });
  });

  r.post('/backfill', guard('RECEPTION'), async (req, res) => {
    const body = parse(backfillBody, req.body);
    res.status(201).json(await visitors.backfill(body.entries, actorOf(req)));
  });

  return r;
}
