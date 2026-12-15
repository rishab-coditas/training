'use client';

import Link from 'next/link';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import { useEventStream } from '@/modules/shell/hooks/useEventStream';
import type { SessionUser } from '@/modules/shell/roles';
import { AdminNav } from '@/modules/admin/components/AdminNav';
import { JobStatus } from '@/modules/admin/components/JobStatus';
import { readCardsResponse } from '@/modules/admin/cards';
import { asList, useRemote } from '@/modules/admin/hooks/useRemote';
import type { JobStatusEntry } from '@/modules/admin/types';

/** The PoolState fields worth showing; the rest of the object is ignored. */
interface PoolState {
  physicallyAvailable?: number;
  inUse?: number;
  reserved?: number;
  freeForOthers?: number;
}

const POOL_FIELDS: [keyof PoolState, string][] = [
  ['inUse', 'In use'],
  ['physicallyAvailable', 'On the desk'],
  ['reserved', 'Held for candidates'],
  ['freeForOthers', 'Free for other visitors'],
];

export function AdminHomeApp({ user }: { user: SessionUser }) {
  const pool = useRemote(async () => ((await api.get('/allocation/pool')) as { state: PoolState }).state);
  const cards = useRemote(async () => readCardsResponse(await api.get('/cards')).counts);
  const jobs = useRemote(async () => asList<JobStatusEntry>(await api.get('/jobs/status'), 'jobs'));

  const { status } = useEventStream('/api/notifications/stream', {
    POOL_STATE_CHANGED: () => {
      void pool.reload();
      void cards.reload();
    },
  });

  return (
    <AppLayout user={user} liveStatus={status} title="Visitor Registry · Admin">
      <AdminNav current="/admin" />
      <div className="flex max-w-5xl flex-col gap-6">
        <section>
          <h1 className="mb-3 text-xl font-semibold">Card pool</h1>
          {pool.error && <p className="text-sm text-red-700">{pool.error}</p>}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {POOL_FIELDS.map(([key, label]) => (
              <div key={key} className="rounded-lg bg-white p-3">
                <dt className="text-xs uppercase text-slate-500">{label}</dt>
                <dd className="text-2xl font-semibold">{pool.data?.[key] ?? '—'}</dd>
              </div>
            ))}
          </dl>
          {cards.data && (
            <p className="mt-2 text-sm text-slate-600">
              Inventory: {cards.data.total} active ({cards.data.available} available, {cards.data.issued} issued,{' '}
              {cards.data.lost} lost), {cards.data.retired} retired.{' '}
              <Link href="/admin/cards" className="text-blue-700 underline">
                Manage cards
              </Link>
            </p>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-lg font-semibold">Background jobs</h2>
          {jobs.error && <p className="text-sm text-red-700">{jobs.error}</p>}
          {jobs.data ? <JobStatus jobs={jobs.data} /> : !jobs.error && <p className="text-slate-500">Loading…</p>}
        </section>
        <section className="flex flex-wrap gap-3 text-sm">
          <Link href="/admin/settings" className="rounded bg-white px-4 py-3 shadow-sm hover:bg-slate-100">
            Tune allocation settings
          </Link>
          <Link href="/admin/users" className="rounded bg-white px-4 py-3 shadow-sm hover:bg-slate-100">
            Users and roles
          </Link>
          <Link href="/admin/audit" className="rounded bg-white px-4 py-3 shadow-sm hover:bg-slate-100">
            Audit log
          </Link>
        </section>
      </div>
    </AppLayout>
  );
}
