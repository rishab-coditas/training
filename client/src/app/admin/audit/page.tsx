import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { AuditApp } from './AuditApp';

export const metadata: Metadata = { title: 'Audit log · Admin · Visitor Registry' };

export default async function AdminAuditPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['ADMIN']} session={session}>
      {session && <AuditApp user={session} />}
    </RequireRole>
  );
}
