'use client';

import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui/Table';
import { cn } from '@/components/ui/cn';
import { visitorTypeLabel, type QueueItem } from '../reception.types';

export interface QueueListProps {
  /** Ranked by the server (`GET /api/visits/queue`); shown in that order. */
  items: QueueItem[];
  selectedId: string | null;
  onSelect: (visitId: string) => void;
}

/** Status label by allocation decision (spec R2). */
export function statusLabel(item: Pick<QueueItem, 'decision' | 'waitEstimateMinutes'>): string {
  switch (item.decision.action) {
    case 'ISSUE':
      return 'READY';
    case 'WAIT':
      return item.waitEstimateMinutes != null
        ? `WAIT ~${Math.max(1, Math.round(item.waitEstimateMinutes))} min`
        : 'WAIT';
    case 'VERIFY':
      return 'CHECK ID';
    case 'AWAIT_APPROVAL':
      return 'AWAITING TA';
    default:
      return item.decision.action;
  }
}

const STATUS_TONE: Record<string, BadgeTone> = {
  ISSUE: 'success',
  WAIT: 'warning',
  VERIFY: 'info',
  AWAIT_APPROVAL: 'neutral',
};

export function QueueList({ items, selectedId, onSelect }: QueueListProps) {
  return (
    <Table aria-label="Waiting queue">
      <TableHead>
        <TableRow>
          <TableHeaderCell>#</TableHeaderCell>
          <TableHeaderCell>Name</TableHeaderCell>
          <TableHeaderCell>Type</TableHeaderCell>
          <TableHeaderCell>Tier</TableHeaderCell>
          <TableHeaderCell>Status</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((item, index) => {
          const selected = item.visitId === selectedId;
          return (
            <TableRow
              key={item.visitId}
              aria-selected={selected}
              onClick={() => onSelect(item.visitId)}
              className={cn('cursor-pointer hover:bg-blue-50', selected && 'bg-blue-100 outline-2 outline-blue-600')}
            >
              <TableCell className="tabular-nums">{index + 1}</TableCell>
              <TableCell>
                {/* The button makes the row reachable by keyboard; its click bubbles to the row. */}
                <button
                  type="button"
                  className="text-left font-medium underline-offset-2 hover:underline"
                  aria-pressed={selected}
                >
                  {item.fullName}
                </button>
              </TableCell>
              <TableCell>{visitorTypeLabel(item.visitorType)}</TableCell>
              <TableCell>
                <Badge tone={item.priorityTier <= 2 ? 'info' : 'neutral'}>T{item.priorityTier}</Badge>
              </TableCell>
              <TableCell>
                <Badge tone={STATUS_TONE[item.decision.action] ?? 'neutral'}>{statusLabel(item)}</Badge>
              </TableCell>
            </TableRow>
          );
        })}
        {items.length === 0 && (
          <TableRow>
            <TableCell colSpan={5} className="py-6 text-center text-slate-600">
              Nobody is waiting.
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
