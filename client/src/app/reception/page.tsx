import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { ReceptionApp } from './ReceptionApp';

export const metadata: Metadata = { title: 'Reception · Visitor Registry' };

export default async function ReceptionPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['RECEPTION']} session={session}>
      {session && <ReceptionApp user={session} />}
    </RequireRole>
  );
}
