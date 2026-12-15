'use client';

import type { RegisterCardBody } from '@vr/shared';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { AdminNav } from '@/modules/admin/components/AdminNav';
import { CardInventory, type CardsApi } from '@/modules/admin/components/CardInventory';
import { readCardsResponse } from '@/modules/admin/cards';
import { useRemote } from '@/modules/admin/hooks/useRemote';

const path = (code: string, action: string) => `/cards/${encodeURIComponent(code)}/${action}`;

const cardsApi: CardsApi = {
  register: (input) => api.post('/cards', input satisfies RegisterCardBody),
  markLost: (code) => api.post(path(code, 'lost'), {}),
  markFound: (code) => api.post(path(code, 'found'), {}),
  retire: (code) => api.post(path(code, 'retire'), {}),
};

export function CardsApp({ user }: { user: SessionUser }) {
  const inventory = useRemote(async () => readCardsResponse(await api.get('/cards')));

  return (
    <AppLayout user={user} title="Visitor Registry · Admin">
      <AdminNav current="/admin/cards" />
      <div className="max-w-5xl">
        <h1 className="mb-4 text-xl font-semibold">Card inventory</h1>
        {inventory.error && (
          <p role="alert" className="mb-3 text-sm text-red-700">
            {inventory.error}
          </p>
        )}
        {inventory.data ? (
          <CardInventory
            cards={inventory.data.cards}
            counts={inventory.data.counts}
            api={cardsApi}
            onChanged={() => void inventory.reload()}
          />
        ) : (
          !inventory.error && <p className="text-slate-500">Loading…</p>
        )}
      </div>
    </AppLayout>
  );
}
