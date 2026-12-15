import { Router } from 'express';
import { z } from 'zod';
import { parse, type Guard } from '../../lib/http';
import type { AuditService } from './audit.service';

const querySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  actorId: z.string().optional(),
  action: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
});

export function createAuditRouter(deps: { audit: AuditService; guard: Guard }) {
  const r = Router();
  r.get('/', deps.guard('ADMIN'), async (req, res) => {
    res.json(await deps.audit.query(parse(querySchema, req.query)));
  });
  return r;
}
