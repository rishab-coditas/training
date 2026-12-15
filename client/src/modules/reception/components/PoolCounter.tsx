import type { ReactNode } from 'react';
import { LiveDot } from '@/modules/shell/components/AppLayout';
import type { StreamStatus } from '@/modules/shell/hooks/useEventStream';
import { cn } from '@/components/ui/cn';
import type { PoolState } from '../reception.types';

export interface PoolCounterProps {
  /** `null` while loading. */
  state: PoolState | null;
  live: StreamStatus;
}

function Tile({
  label,
  value,
  testId,
  tone = 'neutral',
  children,
}: {
  label: string;
  value: number | undefined;
  testId: string;
  tone?: 'neutral' | 'warning';
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-w-28 flex-1 flex-col rounded-lg border px-4 py-2',
        tone === 'warning' ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white',
      )}
    >
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="text-3xl font-bold tabular-nums" data-testid={testId}>
        {value ?? '–'}
      </dd>
      {children}
    </div>
  );
}

/** Total · In use · Held for candidates · Free for others, with the live-connection dot. */
export function PoolCounter({ state, live }: PoolCounterProps) {
  const noneFree = state != null && state.freeForOthers <= 0;
  const allInUse = state != null && state.physicallyAvailable <= 0;

  return (
    <section aria-label="Card pool" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Visitor cards</h2>
        <LiveDot status={live} />
      </div>
      <dl className="flex flex-wrap gap-2">
        <Tile label="Total" value={state?.totalCards} testId="pool-total" />
        <Tile label="In use" value={state?.inUse} testId="pool-in-use">
          {allInUse && <p className="text-sm font-semibold text-red-800">All cards in use</p>}
        </Tile>
        <Tile label="Held for candidates" value={state?.reserved} testId="pool-held" />
        <Tile
          label="Free for others"
          value={state?.freeForOthers}
          testId="pool-free"
          tone={noneFree ? 'warning' : 'neutral'}
        >
          {noneFree && (
            <p role="status" className="text-sm font-semibold text-amber-900">
              No cards free for other visitors
            </p>
          )}
        </Tile>
      </dl>
    </section>
  );
}
