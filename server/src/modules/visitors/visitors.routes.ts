import { Router } from 'express';
import { z } from 'zod';
import { VISITOR_TYPES } from '@vr/shared';
import { actorOf, parse, type Guard } from '../../lib/http';
import { ID_TYPES } from '../verification/verification.service';
import type { VisitorsService } from './visitors.service';

const cardCode = z.string().trim().min(1).max(32);

export function createVisitorsRouter(deps: { visitors: VisitorsService; guard: Guard }) {
  const { visitors, guard } = deps;
  const r = Router();
  const id = (v: unknown) => String(v);

  r.post('/check-in', guard('KIOSK', 'RECEPTION'), async (req, res) => {
    const body = parse(
      z.object({
        declaredPurpose: z.enum(['INTERVIEW', 'DELIVERY', 'VENDOR_WORK', 'OTHER']),
        fullName: z.string().trim().max(120).optional(),
        qrToken: z.string().max(2000).optional(),
        phone: z.string().max(20).optional(),
        email: z.email().optional(),
        company: z.string().max(120).optional(),
        purpose: z.string().max(200).optional(),
        hostName: z.string().max(120).optional(),
        position: z.string().max(120).optional(),
      }),
      req.body,
    );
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
    const body = parse(
      z.object({ cardCode, override: z.boolean().optional(), reason: z.string().max(300).optional() }),
      req.body,
    );
    res.json(await visitors.issueCardForVisit({ visitId: id(req.params.id), ...body }, actorOf(req)));
  });

  r.post('/check-out', guard('RECEPTION'), async (req, res) => {
    const body = parse(z.object({ cardCode }), req.body);
    res.json(await visitors.checkOut(body, actorOf(req)));
  });

  r.post('/:id/photo-id', guard('RECEPTION'), async (req, res) => {
    const body = parse(z.object({ idType: z.enum(ID_TYPES), idLast4: z.string().min(4).max(40) }), req.body);
    res.json(await visitors.markPhotoIdVerified(id(req.params.id), body, actorOf(req)));
  });

  r.post('/:id/deny', guard('RECEPTION'), async (req, res) => {
    const body = parse(z.object({ reason: z.string().trim().min(1).max(300) }), req.body);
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
    const body = parse(
      z.object({
        entries: z
          .array(
            z.object({
              fullName: z.string().trim().min(1).max(120),
              phone: z.string().max(20).nullish(),
              visitorType: z.enum(VISITOR_TYPES),
              cardCode,
              checkedInAt: z.coerce.date(),
              checkedOutAt: z.coerce.date().nullish(),
            }),
          )
          .min(1)
          .max(500),
      }),
      req.body,
    );
    res.status(201).json(await visitors.backfill(body.entries, actorOf(req)));
  });

  return r;
}
