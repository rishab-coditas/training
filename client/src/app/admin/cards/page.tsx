import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { CardsApp } from './CardsApp';

export const metadata: Metadata = { title: 'Cards · Admin · Visitor Registry' };

export default async function AdminCardsPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['ADMIN']} session={session}>
      {session && <CardsApp user={session} />}
    </RequireRole>
  );
}
