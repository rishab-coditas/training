import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { TaHomeApp } from './TaHomeApp';

export const metadata: Metadata = { title: 'Today · TA · Visitor Registry' };

export default async function TaHomePage() {
  const session = await getSession();
  return (
    <RequireRole roles={['TA']} session={session}>
      {session && <TaHomeApp user={session} />}
    </RequireRole>
  );
}
