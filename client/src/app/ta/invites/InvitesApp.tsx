'use client';

import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { InviteExport } from '@/modules/ta-portal/components/InviteExport';
import { TaNav } from '@/modules/ta-portal/components/TaNav';

export function InvitesApp({ user }: { user: SessionUser }) {
  return (
    <AppLayout user={user} title="Visitor Registry · TA">
      <TaNav current="/ta/invites" />
      <div className="flex max-w-3xl flex-col gap-4">
        <h1 className="text-xl font-semibold">QR invites</h1>
        <p className="text-slate-600">
          Pick an interview date to download that day&apos;s candidates with their QR check-in codes, as a CSV or as a
          ZIP of QR images to attach to invites.
        </p>
        <InviteExport />
      </div>
    </AppLayout>
  );
}
