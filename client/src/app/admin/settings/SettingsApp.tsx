'use client';

import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { AdminNav } from '@/modules/admin/components/AdminNav';
import { SettingsForm } from '@/modules/admin/components/SettingsForm';
import { activeCards, readCardsResponse } from '@/modules/admin/cards';
import { useRemote } from '@/modules/admin/hooks/useRemote';
import type { Settings } from '@/modules/admin/types';

export function SettingsApp({ user }: { user: SessionUser }) {
  const data = useRemote(async () => {
    const [settings, cards] = await Promise.all([
      api.get('/settings').then((r) => (r as { settings: Settings }).settings),
      api.get('/cards'),
    ]);
    return { settings, totalCards: activeCards(readCardsResponse(cards).counts) };
  });

  return (
    <AppLayout user={user} title="Visitor Registry · Admin">
      <AdminNav current="/admin/settings" />
      <div className="max-w-4xl">
        <h1 className="mb-4 text-xl font-semibold">Settings</h1>
        {data.error && (
          <p role="alert" className="text-sm text-red-700">
            {data.error}
          </p>
        )}
        {data.data ? (
          <SettingsForm
            initial={data.data.settings}
            totalCards={data.data.totalCards}
            save={(patch) => api.patch('/settings', patch)}
          />
        ) : (
          !data.error && <p className="text-slate-500">Loading…</p>
        )}
      </div>
    </AppLayout>
  );
}
