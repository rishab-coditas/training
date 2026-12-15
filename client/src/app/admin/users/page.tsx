import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { UsersApp } from './UsersApp';

export const metadata: Metadata = { title: 'Users · Admin · Visitor Registry' };

export default async function AdminUsersPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['ADMIN']} session={session}>
      {session && <UsersApp user={session} />}
    </RequireRole>
  );
}
