import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { RoundsApp } from './RoundsApp';

export const metadata: Metadata = { title: 'Rounds · TA · Visitor Registry' };

export default async function TaRoundsPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['INTERVIEWER', 'TA']} session={session}>
      {session && <RoundsApp user={session} />}
    </RequireRole>
  );
}
