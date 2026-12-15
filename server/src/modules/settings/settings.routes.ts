import { Router } from 'express';
import { settingsPatchBody } from '@vr/shared';
import { actorOf, parse, type Guard } from '../../lib/http';
import type { SettingsService } from './settings.service';

export function createSettingsRouter(deps: { settings: SettingsService; guard: Guard }) {
  const r = Router();
  r.get('/', deps.guard('RECEPTION', 'TA'), async (_req, res) => {
    res.json({ settings: await deps.settings.getAll() });
  });
  r.patch('/', deps.guard('ADMIN'), async (req, res) => {
    const patch = parse(settingsPatchBody, req.body);
    res.json({ settings: await deps.settings.update(patch, actorOf(req)) });
  });
  return r;
}
