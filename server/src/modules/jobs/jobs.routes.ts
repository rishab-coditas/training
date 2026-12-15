import { Router } from 'express';
import type { Guard } from '../../lib/http';
import type { JobStatus } from './jobs.registry';

export function createJobsRouter(deps: { status(): JobStatus[]; guard: Guard }) {
  const r = Router();
  r.get('/status', deps.guard('ADMIN'), (_req, res) => {
    res.json({ jobs: deps.status() });
  });
  return r;
}
