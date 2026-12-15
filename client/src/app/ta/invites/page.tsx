import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { InvitesApp } from './InvitesApp';

export const metadata: Metadata = { title: 'Invites · TA · Visitor Registry' };

export default async function TaInvitesPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['TA']} session={session}>
      {session && <InvitesApp user={session} />}
    </RequireRole>
  );
}
