import type { Notifier } from '../../notifications/notifications.types';
import type { JobResult } from '../jobs.types';

export function createOverdueCardsJob(deps: {
  cards: { findOverdue(now: Date): Promise<{ cardCode: string; visitId: string; overdueMinutes: number }[]> };
  visits: { findById(id: string): Promise<{ fullName: string; visitorType: string } | null> };
  notifications: Pick<Notifier, 'notify'>;
}) {
  return async (now: Date): Promise<JobResult> => {
    const overdue = await deps.cards.findOverdue(now);
    for (const card of overdue) {
      const visit = await deps.visits.findById(card.visitId);
      // Dedupe on card:<code> lives in notifications, so a re-run within 10 min stays quiet.
      await deps.notifications.notify({
        type: 'CARD_OVERDUE',
        audienceRoles: ['RECEPTION'],
        entityKey: `card:${card.cardCode}`,
        payload: {
          cardCode: card.cardCode,
          visitId: card.visitId,
          visitorName: visit?.fullName ?? 'Unknown',
          visitorType: visit?.visitorType ?? 'OTHER',
          overdueMinutes: card.overdueMinutes,
        },
      });
    }
    return { job: 'overdue-cards', ok: true, counts: { overdue: overdue.length } };
  };
}
