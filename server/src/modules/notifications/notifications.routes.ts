import { Router } from 'express';
import { actorOf, type Guard } from '../../lib/http';
import { NotFoundError } from '../../lib/errors';
import type { NotificationsService } from './notifications.service';
import type { createSseBroadcaster } from './sse.broadcaster';

export function createNotificationsRouter(deps: {
  notifications: NotificationsService;
  broadcaster: ReturnType<typeof createSseBroadcaster>;
  guard: Guard;
}) {
  const r = Router();
  const anyone = deps.guard('ADMIN', 'RECEPTION', 'TA', 'INTERVIEWER', 'KIOSK');

  r.get('/stream', anyone, (req, res) => {
    deps.broadcaster.subscribe(res, req.user!);
  });

  r.get('/', anyone, async (req, res) => {
    res.json({ notifications: await deps.notifications.listOpen(req.user!.role) });
  });

  r.post('/:id/ack', anyone, async (req, res) => {
    const n = await deps.notifications.acknowledge(String(req.params.id), actorOf(req));
    if (!n) throw new NotFoundError('Notification not found');
    res.json({ notification: n });
  });

  return r;
}
