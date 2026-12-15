import type { Notifier } from '../../notifications/notifications.types';
import type { JobResult } from '../jobs.types';

export function createNoShowJob(deps: {
  interviews: { markNoShows(now: Date): Promise<{ id: string; fullName?: string; externalId?: string }[]> };
  notifications: Pick<Notifier, 'notify' | 'publishLive'>;
}) {
  return async (now: Date): Promise<JobResult> => {
    const marked = await deps.interviews.markNoShows(now);
    if (marked.length > 0) {
      await deps.notifications.notify({
        type: 'NO_SHOW_RELEASED',
        audienceRoles: ['RECEPTION', 'TA'],
        entityKey: `no-show:${now.toISOString().slice(0, 16)}`,
        payload: { count: marked.length, names: marked.map((c) => c.fullName ?? c.externalId ?? c.id) },
      });
      deps.notifications.publishLive({ type: 'POOL_STATE_CHANGED', data: { at: now } }, ['RECEPTION', 'TA']);
    }
    return { job: 'no-show-release', ok: true, counts: { marked: marked.length } };
  };
}
