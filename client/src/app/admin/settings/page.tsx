import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { SettingsApp } from './SettingsApp';

export const metadata: Metadata = { title: 'Settings · Admin · Visitor Registry' };

export default async function AdminSettingsPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['ADMIN']} session={session}>
      {session && <SettingsApp user={session} />}
    </RequireRole>
  );
}
