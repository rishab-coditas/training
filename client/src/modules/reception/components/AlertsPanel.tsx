'use client';

import { Button } from '@/components/ui/Button';
import type { AlertItem } from '../reception.types';

export interface AlertsPanelProps {
  alerts: AlertItem[];
  onAck: (id: string) => void;
  /** IDs being acknowledged right now. */
  pendingIds?: readonly string[];
}

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : undefined;

/** Staff-facing copy per notification type. */
export function alertText({ type, payload }: Pick<AlertItem, 'type' | 'payload'>): string {
  const card = str(payload.cardCode) ?? str(payload.card);
  const name = str(payload.visitorName) ?? str(payload.candidateName) ?? str(payload.name);
  const who = name ? ` (${name})` : '';
  switch (type) {
    case 'CARD_OVERDUE':
      return `${card ?? 'A card'} is ${str(payload.overdueMinutes) ?? '?'} min overdue${who}`;
    case 'CARD_RETURN_EXPECTED':
      return `${name ?? 'A visitor'} is finished: collect card ${card ?? ''}`.trim();
    case 'CARD_POOL_LOW':
      return 'Card pool low: nothing left for other visitors';
    case 'NO_SHOW_RELEASED':
      return name
        ? `${name} did not arrive; their held card is released`
        : 'Held cards released for candidates who did not arrive';
    case 'WALK_IN_DECIDED': {
      const decision = str(payload.decision)?.toUpperCase();
      const approved = payload.approved === true || decision === 'APPROVED' || decision === 'APPROVE';
      const rejected = payload.approved === false || decision === 'REJECTED' || decision === 'REJECT';
      const verdict = approved ? 'approved' : rejected ? 'rejected' : 'decided';
      return `Walk-in ${verdict}${name ? `: ${name}` : ''}`;
    }
    case 'WALK_IN_APPROVAL_NEEDED':
      return `Walk-in waiting for TA approval${name ? `: ${name}` : ''}`;
    case 'VERIFICATION_FAILED':
      return `${name ?? 'A visitor'} could not be verified at the kiosk: check photo ID`;
    case 'IMPORT_FAILED':
      return 'Interview sheet import failed';
    default: {
      const text = type.replace(/_/g, ' ').toLowerCase();
      return text.charAt(0).toUpperCase() + text.slice(1);
    }
  }
}

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

/** Open notifications, newest first, each with an Acknowledge button. */
export function AlertsPanel({ alerts, onAck, pendingIds = [] }: AlertsPanelProps) {
  const sorted = [...alerts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return (
    <section aria-labelledby="alerts-heading" className="flex flex-col gap-2">
      <h2 id="alerts-heading" className="text-lg font-semibold">
        Alerts {alerts.length > 0 && <span className="text-slate-600">({alerts.length})</span>}
      </h2>
      {sorted.length === 0 ? (
        <p className="text-slate-600">No open alerts.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sorted.map((alert) => {
            const text = alertText(alert);
            const urgent = alert.type === 'CARD_OVERDUE' || alert.type === 'VERIFICATION_FAILED';
            return (
              <li
                key={alert.id}
                className={
                  urgent
                    ? 'flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 p-3'
                    : 'flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3'
                }
              >
                <div className="flex-1">
                  <p className="font-medium">{text}</p>
                  <time dateTime={alert.createdAt} className="text-sm text-slate-600">
                    {formatTime(alert.createdAt)}
                  </time>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Acknowledge: ${text}`}
                  disabled={pendingIds.includes(alert.id)}
                  onClick={() => onAck(alert.id)}
                >
                  Acknowledge
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
