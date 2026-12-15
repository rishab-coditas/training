import { Router } from 'express';
import { auditQuery } from '@vr/shared';
import { parse, type Guard } from '../../lib/http';
import type { AuditService } from './audit.service';

export function createAuditRouter(deps: { audit: AuditService; guard: Guard }) {
  const r = Router();
  r.get('/', deps.guard('ADMIN'), async (req, res) => {
    res.json(await deps.audit.query(parse(auditQuery, req.query)));
  });
  return r;
}
