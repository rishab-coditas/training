import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { AdminHomeApp } from './AdminHomeApp';

export const metadata: Metadata = { title: 'Overview · Admin · Visitor Registry' };

export default async function AdminHomePage() {
  const session = await getSession();
  return (
    <RequireRole roles={['ADMIN']} session={session}>
      {session && <AdminHomeApp user={session} />}
    </RequireRole>
  );
}
